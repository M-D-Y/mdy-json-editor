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

import { expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createEditor } from '@mdy-json-editor/core';
import { JsonField } from './JsonField.js';
import { TreeTable } from './TreeTable.js';

const text = '{"a": 1, "b": "text", "c": {"d": true, "e": null}, "list": [1, 2]}';

type MountOptions = { text?: string; readOnly?: boolean; onError?: (m: string) => void; confirm?: (m: string) => boolean };

function mount(options: MountOptions = {}) {
  const editor = createEditor({ text: options.text ?? text });
  const errors: string[] = [];
  const { container } = render(
    <TreeTable editor={editor} readOnly={options.readOnly} confirm={options.confirm} onError={m => errors.push(m)} />,
  );
  const tree = container.querySelector('[role="treegrid"]') as HTMLElement;
  fireEvent.focus(tree);
  // корень → a (строка 1)
  fireEvent.keyDown(tree, { key: 'ArrowDown' });
  const step = (n: number) => {
    for (let i = 0; i < n; i++) fireEvent.keyDown(tree, { key: 'ArrowDown' });
  };
  const toColumn = (name: string) => {
    const current = container.querySelector('.jte-cell-active')?.getAttribute('data-column');
    const order = ['key', 'type', 'value'];
    const diff = order.indexOf(name) - order.indexOf(current ?? '');
    for (let i = 0; i < Math.abs(diff); i++) fireEvent.keyDown(tree, { key: 'Tab', shiftKey: diff < 0 });
  };
  return { editor, container, tree, errors, step, toColumn };
}

const activeKey = (container: HTMLElement) => container.querySelector('.jte-row-active .jte-key-text')?.textContent;

it('edits a number value: a typed character opens the editor, Enter commits, Escape cancels', () => {
  const { editor, tree, toColumn } = mount();
  toColumn('value');
  fireEvent.keyDown(tree, { key: '7' });
  const input = screen.getByLabelText('Value') as HTMLInputElement;
  expect(input.value).toBe('7');
  fireEvent.change(input, { target: { value: '75' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(screen.queryByLabelText('Value')).toBeNull();
  expect(editor.text).toBe('{"a": 75, "b": "text", "c": {"d": true, "e": null}, "list": [1, 2]}');

  fireEvent.keyDown(tree, { key: 'F2' });
  fireEvent.change(screen.getByLabelText('Value'), { target: { value: '1' } });
  fireEvent.keyDown(screen.getByLabelText('Value'), { key: 'Escape' });
  expect(editor.text).toContain('"a": 75');
  expect(editor.undo()).toBe(true);
  expect(editor.text).toBe(text);
});

it('rejects text for an integer and commits a string as is', () => {
  const { editor, tree, step, toColumn } = mount();
  step(1); // b
  toColumn('value');
  fireEvent.keyDown(tree, { key: 'Enter' });
  fireEvent.change(screen.getByLabelText('Value'), { target: { value: 'new "text"' } });
  fireEvent.keyDown(screen.getByLabelText('Value'), { key: 'Enter' });
  expect(editor.text).toContain('"b": "new \\"text\\""');

  fireEvent.keyDown(tree, { key: 'ArrowUp' });
  fireEvent.keyDown(tree, { key: 'Enter' });
  fireEvent.change(screen.getByLabelText('Value'), { target: { value: 'abc' } });
  fireEvent.keyDown(screen.getByLabelText('Value'), { key: 'Enter' });
  expect(screen.getByLabelText('Value').getAttribute('aria-invalid')).toBe('true');
  expect(editor.text).toContain('"a": 1');
});

it('toggles a boolean with the checkbox', () => {
  const { editor, container } = mount();
  const row = Array.from(container.querySelectorAll('.jte-row')).find(r => r.querySelector('.jte-key-text')?.textContent === 'd');
  fireEvent.mouseDown(row!, { button: 0 });
  fireEvent.doubleClick(row!.querySelector('[data-column="value"]')!);
  const box = screen.getByLabelText('Value') as HTMLInputElement;
  expect(box.type).toBe('checkbox');
  expect(box.checked).toBe(true);
  fireEvent.click(box);
  expect(editor.text).toContain('"d": false');
});

it('renames a key and reports duplicates', () => {
  const { editor, tree, errors } = mount();
  fireEvent.keyDown(tree, { key: 'Enter' });
  fireEvent.change(screen.getByLabelText('Key'), { target: { value: 'x' } });
  fireEvent.keyDown(screen.getByLabelText('Key'), { key: 'Enter' });
  expect(editor.text).toContain('"x": 1');

  fireEvent.keyDown(tree, { key: 'Enter' });
  fireEvent.change(screen.getByLabelText('Key'), { target: { value: 'b' } });
  fireEvent.keyDown(screen.getByLabelText('Key'), { key: 'Enter' });
  expect(errors).toEqual(['Key "b" already exists']);
  expect(editor.text).toContain('"x": 1');
});

it('changes the scalar type and asks before discarding children', () => {
  const confirm = vi.fn(() => true);
  const { editor, tree, toColumn, step, container } = mount({ confirm });
  // a: 1 (integer) → string
  toColumn('type');
  fireEvent.keyDown(tree, { key: 'Enter' });
  fireEvent.change(screen.getByLabelText('Value type'), { target: { value: 'string' } });
  expect(editor.text).toContain('"a": "1"');

  // list: [1, 2] → object с подтверждением
  const row = Array.from(container.querySelectorAll('.jte-row')).find(r => r.querySelector('.jte-key-text')?.textContent === 'list')!;
  fireEvent.mouseDown(row, { button: 0 });
  fireEvent.doubleClick(row.querySelector('[data-column="type"]')!);
  fireEvent.change(screen.getByLabelText('Value type'), { target: { value: 'object' } });
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(editor.text).toContain('"list": {}');

  // отказ сохраняет детей
  confirm.mockReturnValueOnce(false);
  const c = Array.from(container.querySelectorAll('.jte-row')).find(r => r.querySelector('.jte-key-text')?.textContent === 'c')!;
  fireEvent.mouseDown(c, { button: 0 });
  fireEvent.doubleClick(c.querySelector('[data-column="type"]')!);
  fireEvent.change(screen.getByLabelText('Value type'), { target: { value: 'array' } });
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(editor.text).toContain('"c": {"d": true, "e": null}');
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(editor.text).toContain('"c": {"d": true, "e": null}');
});

it('deletes with confirmation for containers, inserts after the active scalar, moves with Alt+arrows', () => {
  const confirm = vi.fn(() => true);
  const { editor, tree, container, errors } = mount({ confirm });
  // a: 1 — скаляр, удаляется без вопроса
  fireEvent.keyDown(tree, { key: 'Delete' });
  expect(editor.text).toBe('{"b": "text", "c": {"d": true, "e": null}, "list": [1, 2]}');
  expect(confirm).not.toHaveBeenCalled();
  expect(activeKey(container)).toBe('b');

  // c — контейнер: вопрос
  fireEvent.keyDown(tree, { key: 'ArrowDown' });
  fireEvent.keyDown(tree, { key: 'Delete' });
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(editor.text).toBe('{"b": "text", "list": [1, 2]}');

  // Insert после b
  fireEvent.keyDown(tree, { key: 'ArrowUp' });
  fireEvent.keyDown(tree, { key: 'Insert' });
  expect(editor.text).toBe('{"b": "text", "field": null, "list": [1, 2]}');
  // новое поле сразу открывается для переименования
  expect(activeKey(container)).toBeUndefined();
  expect((screen.getByLabelText('Key') as HTMLInputElement).value).toBe('field');
  fireEvent.change(screen.getByLabelText('Key'), { target: { value: 'n' } });
  fireEvent.keyDown(screen.getByLabelText('Key'), { key: 'Enter' });

  // однострочный документ перемещение не поддерживает — модель сообщает об этом
  fireEvent.keyDown(tree, { key: 'ArrowDown', altKey: true });
  expect(errors).toEqual(['Move is not supported here']);
  expect(editor.text).toBe('{"b": "text", "n": null, "list": [1, 2]}');
});

it('opens no editor for null, array keys and the root, and respects readOnly', () => {
  const { editor, tree, errors, container, toColumn } = mount();
  // корень: только type и value имеют смысл; ключ корня не редактируется
  fireEvent.keyDown(tree, { key: 'Home' });
  fireEvent.keyDown(tree, { key: 'Enter' });
  expect(errors).toEqual(['The root node cannot be edited here']);

  const e = Array.from(container.querySelectorAll('.jte-row')).find(r => r.querySelector('.jte-key-text')?.textContent === 'e')!;
  fireEvent.mouseDown(e, { button: 0 });
  toColumn('value');
  fireEvent.keyDown(tree, { key: 'Enter' });
  expect(errors[errors.length - 1]).toContain('null');

  const ro = mount({ readOnly: true });
  ro.toColumn('value');
  fireEvent.keyDown(ro.tree, { key: '7' });
  fireEvent.keyDown(ro.tree, { key: 'Delete' });
  fireEvent.keyDown(ro.tree, { key: 'z', ctrlKey: true });
  expect(screen.queryByLabelText('Value')).toBeNull();
  expect(ro.editor.text).toBe(text);
  expect(ro.editor.undo()).toBe(false);
  void editor;
});

it('JsonField enables the toolbar buttons for the active row and shows edit errors', () => {
  const editor = createEditor({ text });
  const seen: string[] = [];
  const { container } = render(<JsonField editor={editor} onError={m => seen.push(m)} />);
  const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
  expect(button('Add').disabled).toBe(true);

  const tree = container.querySelector('[role="treegrid"]') as HTMLElement;
  fireEvent.focus(tree);
  expect(button('Add').disabled).toBe(false);
  fireEvent.click(button('Delete'));
  expect(container.querySelector('[role="alert"]')?.textContent).toContain('The root node cannot be edited here');
  expect(seen).toEqual(['The root node cannot be edited here']);

  fireEvent.keyDown(tree, { key: 'ArrowDown' });
  fireEvent.click(button('Add'));
  expect(editor.text).toContain('"a": 1, "field": null');
  expect(editor.undo()).toBe(true);
  expect(editor.text).toBe(text);
});

it('moves the active row with Alt+arrows in a multi-line document', () => {
  const { editor, tree, container, errors } = mount({ text: '{\n  "a": 1,\n  "b": 2\n}' });
  fireEvent.keyDown(tree, { key: 'ArrowDown', altKey: true });
  fireEvent.keyDown(tree, { key: 'ArrowDown', altKey: true });
  expect(errors).toEqual(['Already at the bottom']);
  expect(editor.text).toBe('{\n  "b": 2,\n  "a": 1\n}');
  expect(activeKey(container)).toBe('a');
  fireEvent.keyDown(tree, { key: 'ArrowUp', altKey: true });
  fireEvent.keyDown(tree, { key: 'ArrowUp', altKey: true });
  expect(editor.text).toBe('{\n  "a": 1,\n  "b": 2\n}');
  expect(activeKey(container)).toBe('a');
});
