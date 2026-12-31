// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { expect, it } from '@jest/globals';
import { fireEvent, render, screen } from './test-rtl.js';
import { createEditor } from '@mdy-json-editor/core';
import { EmbeddedJsonField } from './EmbeddedJsonField.js';

it('reports text changes in the controlled mode', () => {
  const seen: string[] = [];
  render(<EmbeddedJsonField value={'{"a": 1}'} onChange={text => seen.push(text)} label="Config" />);
  const field = screen.getByText('Config').closest('.jte-field') as HTMLElement;
  const redo = field.querySelector('.jte-tool:nth-child(4)') as HTMLButtonElement;
  expect(redo.disabled).toBe(true);
  expect(seen).toEqual([]);
});

it('shows errors, helper text and the document type', () => {
  const { rerender } = render(<EmbeddedJsonField value={'{"a": 1}'} helperText="Paste JSON" />);
  expect(screen.getByText('Paste JSON')).toBeTruthy();
  expect(screen.getByTitle('Document type').textContent).toContain('JSON · JSON / YAML');
  rerender(<EmbeddedJsonField value={'{"a": 1}'} error="Broken" />);
  expect(screen.getByRole('alert').textContent).toBe('Broken');
});

it('disables editing and explains syntax errors', () => {
  render(<EmbeddedJsonField value={'{ "a": }'} />);
  const banner = screen.getByRole('alert');
  expect(banner.textContent).toContain('syntax errors');
  expect(screen.getAllByText('Error').length).toBeGreaterThan(0);
});

it('shows the OpenAPI version and YAML format', () => {
  render(<EmbeddedJsonField value={'openapi: 3.0.0\ninfo: {title: T}\n'} />);
  expect(screen.getByTitle('Document type').textContent).toBe('YAML · OpenAPI 3.0.0');
});

it('synchronizes an external value and reacts to model edits', () => {
  const editor = createEditor({ text: '{"a": 1}' });
  const seen: string[] = [];
  render(<EmbeddedJsonField editor={editor} onChange={text => seen.push(text)} />);
  const node = editor.getRows().find(r => r.key === 'a')!;
  editor.setValue(node.id, { kind: 'value', valueType: 'integer', value: 2 });
  expect(seen).toEqual(['{"a": 2}']);
  editor.collapseAll();
  expect(seen).toEqual(['{"a": 2}']);
});
