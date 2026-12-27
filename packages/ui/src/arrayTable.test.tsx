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
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createEditor } from '@mdy-json-editor/core';
import { TreeTable } from './TreeTable.js';

// users: массив объектов с разными наборами ключей; nums: массив скаляров
const text = '{"users": [{"name": "Ann", "age": 30}, {"name": "Bob", "city": "Berlin"}], "nums": [1, 2]}';

function mount(source = text) {
  const editor = createEditor({ text: source });
  const errors: string[] = [];
  const { container } = render(<TreeTable editor={editor} confirm={() => true} onError={m => errors.push(m)} />);
  const tree = container.querySelector('[role="treegrid"]') as HTMLElement;
  fireEvent.focus(tree);
  return { editor, container, tree, errors };
}

const rowKeys = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('[role="row"] .jte-key-text')).map(e => e.textContent);
const table = () => screen.getByRole('table', { name: 'users as table' });
const headCells = () => Array.from(table().querySelectorAll('[role="columnheader"]')).map(e => e.textContent);

it('switches an array of objects between list and table and keeps the mode by path', () => {
  const { container, editor } = mount();
  const buttons = screen.getAllByRole('group', { name: 'Show the array as' });
  expect(buttons.length).toBe(2);
  // у массива скаляров таблица недоступна
  expect(within(buttons[1]).getByRole('button', { name: 'Table' }).hasAttribute('disabled')).toBe(true);

  expect(rowKeys(container)).toEqual(['(root)', 'users', '[0]', '[1]', 'nums', '[0]', '[1]']);
  fireEvent.click(within(buttons[0]).getByRole('button', { name: 'Table' }));
  expect(headCells()).toEqual(['name', 'age', 'city']);
  expect(table().querySelectorAll('.jte-array-item').length).toBe(2);
  expect(rowKeys(container)).toEqual(['(root)', 'users', 'nums', '[0]', '[1]']);
  expect(within(buttons[0]).getByRole('button', { name: 'Table' }).getAttribute('aria-pressed')).toBe('true');

  // режим переживает пересборку строк и возвращается к списку
  editor.expandAll();
  expect(table()).toBeTruthy();
  fireEvent.click(within(screen.getAllByRole('group', { name: 'Show the array as' })[0]).getByRole('button', { name: 'List' }));
  expect(screen.queryByRole('table')).toBeNull();
  // после expandAll список показывает и поля элементов
  expect(rowKeys(container).slice(0, 3)).toEqual(['(root)', 'users', '[0]']);
  expect(rowKeys(container)).toContain('city');
});

it('edits a cell in place and walks the cells with the keyboard', () => {
  const { editor, tree, container } = mount();
  fireEvent.click(within(screen.getAllByRole('group', { name: 'Show the array as' })[0]).getByRole('button', { name: 'Table' }));

  // корень → users → (ArrowRight) первая строка таблицы
  fireEvent.keyDown(tree, { key: 'ArrowDown' });
  fireEvent.keyDown(tree, { key: 'ArrowRight' });
  expect(table().querySelectorAll('.jte-row-active').length).toBe(1);
  expect(table().querySelector('.jte-cell-active')?.textContent).toBe('0');
  fireEvent.keyDown(tree, { key: 'Tab' });
  expect(table().querySelector('.jte-cell-active')?.textContent).toBe('Ann');
  fireEvent.keyDown(tree, { key: 'Tab' });
  expect(table().querySelector('.jte-cell-active')?.textContent).toBe('30');

  // ввод символа открывает редактор значения
  fireEvent.keyDown(tree, { key: '3' });
  fireEvent.change(screen.getByLabelText('Value'), { target: { value: '31' } });
  fireEvent.keyDown(screen.getByLabelText('Value'), { key: 'Enter' });
  expect(editor.text).toContain('{"name": "Ann", "age": 31}');
  expect(editor.undo()).toBe(true);
  expect(editor.text).toBe(text);

  // вниз — вторая строка; ещё вниз — узел nums
  fireEvent.keyDown(tree, { key: 'ArrowDown' });
  expect(table().querySelector('.jte-row-active .jte-array-index')?.textContent).toBe('1');
  fireEvent.keyDown(tree, { key: 'ArrowDown' });
  expect(rowKeys(container).indexOf('nums')).toBeGreaterThan(0);
  expect(container.querySelector('.jte-row-active .jte-key-text')?.textContent).toBe('nums');
});

it('fills a missing key: choosing the type creates the field, then the value is edited', () => {
  const { editor } = mount();
  fireEvent.click(within(screen.getAllByRole('group', { name: 'Show the array as' })[0]).getByRole('button', { name: 'Table' }));
  const second = table().querySelectorAll('.jte-array-item')[1];
  const missing = Array.from(second.querySelectorAll('.jte-array-cell')).find(c => c.querySelector('.jte-array-missing'))!;
  fireEvent.mouseDown(missing);
  expect(missing.classList.contains('jte-cell-active')).toBe(true);
  fireEvent.keyDown(screen.getByRole('treegrid'), { key: 'Enter' });
  fireEvent.change(screen.getByLabelText('Value type'), { target: { value: 'string' } });
  expect(editor.text).toContain('{"name": "Bob", "city": "Berlin", "age": ""}');
  // поле создано, фокус в его ячейке: правка значения
  fireEvent.keyDown(screen.getByRole('treegrid'), { key: 'Enter' });
  fireEvent.change(screen.getByLabelText('Value'), { target: { value: '41' } });
  fireEvent.keyDown(screen.getByLabelText('Value'), { key: 'Enter' });
  expect(editor.text).toContain('"age": "41"');
});

it('adds an item, deletes and moves rows through the shared model', () => {
  const { editor, container, errors } = mount();
  fireEvent.click(within(screen.getAllByRole('group', { name: 'Show the array as' })[0]).getByRole('button', { name: 'Table' }));

  fireEvent.click(screen.getByRole('button', { name: '+ item' }));
  expect(table().querySelectorAll('.jte-array-item').length).toBe(3);
  // новый элемент записывается многострочно, как его оформляет ядро
  expect(editor.text).toMatch(/\{\s*"field": null\s*\}\s*\]/);
  // элемент и его поле — один шаг истории
  expect(editor.undo()).toBe(true);
  expect(editor.text).toBe(text);

  // строка активна → Delete удаляет элемент, Alt+стрелки двигают
  const rows = table().querySelectorAll('.jte-array-item');
  fireEvent.mouseDown(rows[1].querySelector('.jte-array-cell')!);
  const tree = container.querySelector('[role="treegrid"]') as HTMLElement;
  fireEvent.keyDown(tree, { key: 'z', ctrlKey: true, shiftKey: true });
  expect(table().querySelectorAll('.jte-array-item').length).toBe(3);
  fireEvent.keyDown(tree, { key: 'Delete' });
  expect(editor.text).toMatch(/"age": 30\}, \{\s*"field": null\s*\}\]/);

  // однострочный документ перемещение не поддерживает — модель сообщает об этом
  fireEvent.mouseDown(table().querySelectorAll('.jte-array-item')[0].querySelector('.jte-array-cell')!);
  fireEvent.keyDown(tree, { key: 'ArrowDown', altKey: true });
  expect(errors[errors.length - 1]).toBe('Move is not supported here');
});

it('moves rows with Alt+arrows in a multi-line document', () => {
  const multiLine = '{\n  "users": [\n    {"name": "Ann"},\n    {"name": "Bob"}\n  ]\n}';
  const { editor, container } = mount(multiLine);
  fireEvent.click(screen.getByRole('button', { name: 'Table' }));
  const tree = container.querySelector('[role="treegrid"]') as HTMLElement;
  fireEvent.mouseDown(table().querySelectorAll('.jte-array-item')[0].querySelector('.jte-array-cell')!);
  fireEvent.keyDown(tree, { key: 'ArrowDown', altKey: true });
  expect(editor.text).toBe('{\n  "users": [\n    {"name": "Bob"},\n    {"name": "Ann"}\n  ]\n}');
  // выделение следует за перемещённой строкой
  expect(table().querySelector('.jte-row-active .jte-array-index')?.textContent).toBe('1');
});

it('shows the first 100 items and offers the rest', () => {
  const users = Array.from({ length: 150 }, (_, i) => ({ id: i }));
  const { editor } = mount('{"users": ' + JSON.stringify(users) + '}');
  fireEvent.click(screen.getByRole('button', { name: 'Table' }));
  expect(table().querySelectorAll('.jte-array-item').length).toBe(100);
  fireEvent.click(screen.getByRole('button', { name: 'Show 50 more' }));
  expect(table().querySelectorAll('.jte-array-item').length).toBe(150);
  expect(screen.queryByRole('button', { name: /more/ })).toBeNull();
  expect(editor.text).toContain('"id":149}]}');
});
