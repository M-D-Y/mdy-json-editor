// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createEditor } from '@mdy-json-editor/core';
import { TreeTable } from './TreeTable.js';

function mount(source: string) {
  const editor = createEditor({ text: source });
  // Таблица показывается только у развёрнутого узла-массива.
  editor.expandAll();
  const errors: string[] = [];
  const { container } = render(<TreeTable editor={editor} confirm={() => true} onError={m => errors.push(m)} />);
  const tree = container.querySelector('[role="treegrid"]') as HTMLElement;
  fireEvent.focus(tree);
  return { editor, container, tree, errors };
}

const table = () => screen.getByRole('table', { name: /as table/ });
const headCells = () => Array.from(table().querySelectorAll('[role="columnheader"]')).map(e => e.textContent);

it('shows an array of scalars as a table with a single value column', () => {
  const { editor } = mount('{"tags": ["a", "b"]}');
  const group = screen.getByRole('group', { name: 'Show the array as' });
  const tableBtn = within(group).getByRole('button', { name: 'Table' });
  // Переключатель активен для массива скаляров.
  expect(tableBtn.hasAttribute('disabled')).toBe(false);
  fireEvent.click(tableBtn);
  expect(headCells()).toEqual(['value']);
  const rows = table().querySelectorAll('.jte-array-item');
  expect(rows.length).toBe(2);
  expect(rows[0].textContent).toContain('"a"');
  expect(rows[1].textContent).toContain('"b"');
  expect(editor.text).toBe('{"tags": ["a", "b"]}');
});

it('edits a scalar item in place', () => {
  const { editor, tree } = mount('{"nums": [1, 2]}');
  fireEvent.click(within(screen.getByRole('group', { name: 'Show the array as' })).getByRole('button', { name: 'Table' }));
  // корень → nums → первая строка таблицы
  fireEvent.keyDown(tree, { key: 'ArrowDown' });
  fireEvent.keyDown(tree, { key: 'ArrowRight' });
  fireEvent.keyDown(tree, { key: 'Enter' });
  const input = screen.getByLabelText('Value');
  fireEvent.change(input, { target: { value: '10' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(editor.text).toBe('{"nums": [10, 2]}');
});

it('adds a scalar item and lets the type be chosen', () => {
  const { editor } = mount('{"nums": [1]}');
  fireEvent.click(within(screen.getByRole('group', { name: 'Show the array as' })).getByRole('button', { name: 'Table' }));
  fireEvent.click(screen.getByRole('button', { name: '+ item' }));
  expect(editor.text).toContain('null');
  fireEvent.change(screen.getByLabelText('Value type'), { target: { value: 'string' } });
  expect(editor.text).toContain('"nums": [1, ""]');
});

it('shows an empty array as a table with an empty state', () => {
  mount('{"list": []}');
  fireEvent.click(within(screen.getByRole('group', { name: 'Show the array as' })).getByRole('button', { name: 'Table' }));
  expect(table().textContent).toContain('No items yet');
  expect(screen.getByRole('button', { name: '+ item' })).toBeTruthy();
});

it('keeps key columns for an array of objects', () => {
  mount('{"users": [{"name": "Ann"}, {"name": "Bob"}]}');
  fireEvent.click(within(screen.getByRole('group', { name: 'Show the array as' })).getByRole('button', { name: 'Table' }));
  expect(headCells()).toEqual(['name']);
});
