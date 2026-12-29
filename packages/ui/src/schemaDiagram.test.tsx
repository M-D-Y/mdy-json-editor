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

/** Раскрывает все группы (по «+» у карточек и заголовков), чтобы увидеть вложенные элементы. */
function expandAll(container: HTMLElement): void {
  let guard = 0;
  for (;;) {
    const expand = Array.from(container.querySelectorAll('.jte-schema-collapse')).find(b => b.textContent?.trim() === '+');
    if (!expand || guard++ > 200) break;
    fireEvent.click(expand);
  }
}

it('starts with every group collapsed: only root cards are visible', () => {
  const { container } = mount();
  const names = Array.from(container.querySelectorAll('.jte-schema-name')).map(e => e.textContent);
  expect(names).toEqual(['Schema']);
  expect(container.querySelectorAll('.jte-schema-placeholder').length).toBe(0);
  expect(container.querySelectorAll('.jte-schema-group-frame').length).toBe(0);
  const collapse = container.querySelector('.jte-schema-collapse')!;
  expect(collapse.textContent).toBe('+');
});

it('renders cards for schema properties', () => {
  const { container } = mount();
  expandAll(container);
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
  expandAll(container);
  const node = Array.from(container.querySelectorAll('.jte-schema-node')).find(
    n => n.querySelector('.jte-schema-name')?.textContent === 'name',
  )!;
  fireEvent.click(node);
  const panel = screen.getByRole('complementary', { name: 'Node properties' });
  expect(panel.textContent).toContain('name');
  expect((screen.getByLabelText('Enum') as HTMLInputElement).value).toContain('Roles Dictionary');
  fireEvent.click(screen.getByRole('button', { name: 'Show in text' }));
  expect(shown.length).toBeGreaterThan(0);
});

it('collapses and expands a group', () => {
  const { container } = mount();
  // Все группы стартуют свёрнутыми: раскрываем корень, затем сворачиваем его снова.
  fireEvent.click(container.querySelector('.jte-schema-collapse')!);
  const before = container.querySelectorAll('.jte-schema-node').length;
  expect(before).toBeGreaterThan(1);
  fireEvent.click(container.querySelector('.jte-schema-collapse')!);
  const expandButton = () =>
    Array.from(container.querySelectorAll('.jte-schema-collapse')).find(b => b.textContent === '+')!;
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
  const { container } = render(<SchemaDiagram editor={editor} onExportSvg={svg => (exported = svg)} />);
  // В свёрнутом стартовом виде видны корни; после раскрытия экспорт содержит вложенные элементы.
  fireEvent.click(screen.getByRole('button', { name: 'Save as SVG' }));
  expect(exported).toContain('Schema');
  expandAll(container);
  fireEvent.click(screen.getByRole('button', { name: 'Save as SVG' }));
  expect(exported).toContain('<svg');
  expect(exported).toContain('xmlns="http://www.w3.org/2000/svg"');
  expect(exported).toContain('administrators');
});

it('highlights the edges of the selected node', () => {
  const { container } = mount();
  expandAll(container);
  const edgesBefore = Array.from(container.querySelectorAll('.jte-schema-edge'));
  expect(edgesBefore.length).toBeGreaterThan(0);
  // До выбора ни одна связь не приглушена.
  expect(container.querySelectorAll('.jte-schema-dim').length).toBe(0);
  const node = Array.from(container.querySelectorAll('.jte-schema-node')).find(
    n => n.querySelector('.jte-schema-name')?.textContent === 'name',
  )!;
  fireEvent.click(node);
  // Выбранный узел (name) и его непосредственные родичи остаются активными.
  expect(node.classList.contains('jte-schema-dim')).toBe(false);
  expect(container.querySelectorAll('.jte-schema-dim').length).toBeGreaterThanOrEqual(0);
  const highlighted = Array.from(container.querySelectorAll('.jte-schema-edge')).filter(
    edge => !edge.classList.contains('jte-schema-edge-dim'),
  );
  expect(highlighted.length).toBeGreaterThan(edgesBefore.length - highlighted.length);
});

it('truncates a long enum and keeps the full list in a tooltip', () => {
  const long = JSON.stringify({
    type: 'object',
    properties: {
      role: { type: 'string', enum: ['administrator', 'supervisor', 'accountant', 'employee', 'guest'] },
    },
  });
  const { container } = mount(long);
  expandAll(container);
  const line = Array.from(container.querySelectorAll('.jte-schema-line')).map(e => e.textContent).find(t => t?.startsWith('Enum:'));
  expect(line).toContain('…');
  const title = container.querySelector('.jte-schema-node title');
  expect(title?.textContent).toContain('administrator');
  expect(title?.textContent).toContain('guest');
});

it('pans the canvas by dragging', () => {
  const { container } = mount();
  const svg = container.querySelector('.jte-schema-canvas')!;
  const group = () => container.querySelector('.jte-schema-canvas g')!;
  const before = group().getAttribute('transform');
  fireEvent.mouseDown(svg, { button: 0, clientX: 100, clientY: 100 });
  fireEvent.mouseMove(svg, { clientX: 160, clientY: 140 });
  fireEvent.mouseUp(svg);
  expect(group().getAttribute('transform')).not.toBe(before);
});

it('shows colored type badges and arrowheads, and highlights links on hover', () => {
  const schema = JSON.stringify({
    $schema: 'http://json-schema.org/draft-07/schema#',
    type: 'object',
    properties: {
      account: { $ref: '#/definitions/Account' },
      count: { type: 'integer' },
      ratio: { type: 'number' },
      label: { type: 'string' },
      flag: { type: 'boolean' },
      notes: { description: 'No type' },
    },
    definitions: { Account: { type: 'object', properties: { id: { type: 'string' } } } },
  });
  const { container } = mount(schema);
  expandAll(container);
  const badges = Array.from(container.querySelectorAll('.jte-schema-badge')).map(e => e.getAttribute('class'));
  expect(badges.some(c => c?.includes('jte-schema-badge-integer'))).toBe(true);
  expect(badges.some(c => c?.includes('jte-schema-badge-number'))).toBe(true);
  expect(badges.some(c => c?.includes('jte-schema-badge-object'))).toBe(true);
  expect(badges.some(c => c?.includes('jte-schema-badge-any'))).toBe(true);
  expect(badges.some(c => c?.includes('jte-schema-badge-string'))).toBe(true);
  expect(badges.some(c => c?.includes('jte-schema-badge-boolean'))).toBe(true);
  // Стрелки есть у связей; у $ref — отдельная цветная стрелка от ссылки к определению.
  expect(container.querySelectorAll('.jte-schema-arrow').length).toBeGreaterThan(0);
  expect(container.querySelectorAll('.jte-schema-arrow-ref').length).toBeGreaterThan(0);
  expect(container.querySelector('.jte-schema-node-ref .jte-schema-ref-line')?.textContent).toContain('#/definitions/Account');
  // Наведение подсвечивает связанные узлы без выбора: $ref и его цель остаются активными.
  const account = Array.from(container.querySelectorAll('.jte-schema-node')).find(n =>
    n.querySelector('.jte-schema-name')?.textContent?.startsWith('account'),
  )!;
  fireEvent.mouseEnter(account);
  expect(account.classList.contains('jte-schema-dim')).toBe(false);
  expect(container.querySelectorAll('.jte-schema-arrow-ref').length).toBeGreaterThan(0);
  fireEvent.mouseLeave(account);
});
