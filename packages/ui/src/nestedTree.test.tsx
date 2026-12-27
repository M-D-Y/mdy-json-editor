// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import { expect, it } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createEditor } from '@mdy-json-editor/core';
import { TreeTable } from './TreeTable.js';

const text = '{"users": [{"name": "Ann", "address": {"city": "Berlin", "zip": "10115"}, "tags": ["a", "b"]}, {"name": "Bob"}]}';

function mount(source = text) {
  const editor = createEditor({ text: source });
  const errors: string[] = [];
  const { container } = render(<TreeTable editor={editor} confirm={() => true} onError={m => errors.push(m)} />);
  const tree = container.querySelector('[role="treegrid"]') as HTMLElement;
  fireEvent.focus(tree);
  fireEvent.click(within(screen.getAllByRole('group', { name: 'Show the array as' })[0]).getByRole('button', { name: 'Table' }));
  return { editor, container, tree, errors };
}

const table = () => screen.getByRole('table', { name: 'users as table' });
const firstRow = () => table().querySelectorAll('.jte-array-item')[0] as HTMLElement;
const cellByField = (row: HTMLElement, field: string) =>
  Array.from(row.querySelectorAll('.jte-array-cell')).find(c => c.querySelector('.jte-value-preview')?.textContent && c.getAttribute('title')?.startsWith(field + ':')) as HTMLElement;

it('expands a nested object under the array row and edits a value inside it', () => {
  const { editor } = mount();
  const row = firstRow();
  const addressCell = Array.from(row.querySelectorAll('.jte-array-cell')).find(c => c.querySelector('.jte-value-preview')?.textContent === '{ 2 }') as HTMLElement;
  const toggle = within(addressCell).getByRole('button', { name: 'Expand' });
  fireEvent.click(toggle);
  expect(within(addressCell).getByRole('button', { name: 'Collapse' })).toBeTruthy();

  const nested = screen.getByRole('treegrid', { name: 'address nested' });
  const keys = Array.from(nested.querySelectorAll('.jte-key-text')).map(e => e.textContent);
  expect(keys).toEqual(['city', 'zip']);

  // правка значения внутри вложенного дерева
  fireEvent.focus(nested);
  fireEvent.keyDown(nested, { key: 'ArrowDown' });
  fireEvent.keyDown(nested, { key: 'Tab' });
  fireEvent.keyDown(nested, { key: 'Tab' });
  fireEvent.keyDown(nested, { key: 'Enter' });
  const input = screen.getByLabelText('Value');
  fireEvent.change(input, { target: { value: 'Hamburg' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(editor.text).toContain('"city": "Hamburg"');
  expect(editor.text).toContain('"zip": "10115"');
  // вложенное дерево остаётся развёрнутым после пересборки
  expect(screen.getByRole('treegrid', { name: 'address nested' })).toBeTruthy();
});

it('expands a nested array and collapses it again', () => {
  const { editor } = mount();
  const row = firstRow();
  const tagsCell = Array.from(row.querySelectorAll('.jte-array-cell')).find(c => c.querySelector('.jte-value-preview')?.textContent === '[ 2 ]') as HTMLElement;
  fireEvent.click(within(tagsCell).getByRole('button', { name: 'Expand' }));
  const nested = screen.getByRole('treegrid', { name: 'tags nested' });
  expect(Array.from(nested.querySelectorAll('.jte-key-text')).map(e => e.textContent)).toEqual(['[0]', '[1]']);
  expect(editor.text).toBe(text);
  fireEvent.click(within(tagsCell).getByRole('button', { name: 'Collapse' }));
  expect(screen.queryByRole('treegrid', { name: 'tags nested' })).toBeNull();
});

it('creates a missing field and its type as one history step', () => {
  const { editor } = mount();
  const second = table().querySelectorAll('.jte-array-item')[1] as HTMLElement;
  const missing = Array.from(second.querySelectorAll('.jte-array-cell')).find(c => c.querySelector('.jte-array-missing')) as HTMLElement;
  fireEvent.mouseDown(missing);
  fireEvent.keyDown(screen.getByRole('treegrid', { name: 'Document tree' }), { key: 'Enter' });
  fireEvent.change(screen.getByLabelText('Value type'), { target: { value: 'string' } });
  expect(editor.text).toContain('"address": ""');
  // один undo убирает и поле, и выбор типа
  expect(editor.undo()).toBe(true);
  expect(editor.text).toBe(text);
});

it('closes the nested tree when its node disappears', () => {
  const { editor } = mount();
  const row = firstRow();
  const addressCell = Array.from(row.querySelectorAll('.jte-array-cell')).find(c => c.querySelector('.jte-value-preview')?.textContent === '{ 2 }') as HTMLElement;
  fireEvent.click(within(addressCell).getByRole('button', { name: 'Expand' }));
  expect(screen.getByRole('treegrid', { name: 'address nested' })).toBeTruthy();
  // удаляем значение address через модель
  const addressId = editor.getRows()[0].children[0].children[0].children.find(c => c.key === 'address')!.id;
  act(() => {
    editor.remove(addressId);
  });
  expect(screen.queryByRole('treegrid', { name: 'address nested' })).toBeNull();
});
