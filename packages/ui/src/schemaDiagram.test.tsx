// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createEditor } from '@mdy-json-editor/core';
import { SchemaDiagram } from './SchemaDiagram.js';

const SCHEMA = JSON.stringify({
  $schema: 'http://json-schema.org/draft-07/schema#',
  type: 'object',
  properties: {
    administrators: {
      type: 'array',
      uniqueItems: true,
      minItems: 1,
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', enum: ['Roles Dictionary'] },
          enabled: { type: 'boolean', default: true },
        },
      },
    },
    note: { type: 'string', description: 'A free-form note' },
  },
});

function mount(source = SCHEMA) {
  const editor = createEditor({ text: source });
  const shown: (string | number)[][] = [];
  const { container } = render(<SchemaDiagram editor={editor} onShowText={p => shown.push(p)} />);
  return { editor, container, shown };
}

it('renders cards for schema properties', () => {
  const { container } = mount();
  const names = Array.from(container.querySelectorAll('.jte-schema-name')).map(e => e.textContent);
  expect(names).toContain('name');
  expect(names).toContain('enabled');
  // Группа administrators показана рамкой с подписью.
  const groups = Array.from(container.querySelectorAll('.jte-schema-group-label')).map(e => e.textContent);
  expect(groups.some(g => g?.startsWith('administrators'))).toBe(true);
  // Ограничения группы видны в её подписи.
  expect(groups.some(g => g?.includes('unique'))).toBe(true);
  const lines = Array.from(container.querySelectorAll('.jte-schema-line')).map(e => e.textContent);
  expect(lines.some(l => l?.includes('Enum: Roles Dictionary'))).toBe(true);
  expect(lines.some(l => l?.includes('Default: true'))).toBe(true);
});

it('shows the properties panel for a selected node', () => {
  const { container, shown } = mount();
  const node = Array.from(container.querySelectorAll('.jte-schema-node')).find(
    n => n.querySelector('.jte-schema-name')?.textContent === 'name',
  )!;
  fireEvent.click(node);
  const panel = screen.getByRole('complementary', { name: 'Node properties' });
  expect(panel.textContent).toContain('name');
  expect(panel.textContent).toContain('Roles Dictionary');
  expect(shown.length).toBeGreaterThan(0);
});

it('collapses and expands a group', () => {
  const { container } = mount();
  const before = container.querySelectorAll('.jte-schema-node').length;
  // Группа administrators — внешняя; после сворачивания она остаётся карточкой с кнопкой «+».
  const expandButton = () =>
    Array.from(container.querySelectorAll('.jte-schema-collapse')).find(b => b.textContent === '+')!;
  fireEvent.click(container.querySelector('.jte-schema-collapse')!);
  const after = container.querySelectorAll('.jte-schema-node').length;
  expect(after).toBeLessThan(before);
  fireEvent.click(expandButton());
  expect(container.querySelectorAll('.jte-schema-node').length).toBe(before);
});

it('finds a field by name', () => {
  const { container } = mount();
  const input = screen.getByLabelText('Find a field');
  fireEvent.change(input, { target: { value: 'enabled' } });
  expect(screen.getByText('1 match')).toBeTruthy();
  fireEvent.keyDown(input, { key: 'Enter' });
  const panel = screen.getByRole('complementary', { name: 'Node properties' });
  expect(panel.textContent).toContain('enabled');
});

it('explains that a data document has no diagram', () => {
  mount('{"a": 1}');
  expect(screen.getByText(/not a JSON Schema/)).toBeTruthy();
});

it('supports zoom buttons and fit to screen', () => {
  mount();
  const zoomLabel = () => document.querySelector('.jte-schema-zoom')?.textContent;
  expect(zoomLabel()).toBe('100%');
  fireEvent.click(screen.getByLabelText('Zoom in'));
  expect(zoomLabel()).not.toBe('100%');
  fireEvent.click(screen.getByRole('button', { name: 'Fit to screen' }));
  expect(zoomLabel()).toMatch(/%$/);
});

it('exports the diagram as SVG markup', () => {
  const editor = createEditor({ text: SCHEMA });
  let exported = '';
  render(<SchemaDiagram editor={editor} onExportSvg={svg => (exported = svg)} />);
  fireEvent.click(screen.getByRole('button', { name: 'Save as SVG' }));
  expect(exported).toContain('<svg');
  expect(exported).toContain('xmlns="http://www.w3.org/2000/svg"');
  expect(exported).toContain('administrators');
});
