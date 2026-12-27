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
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createEditor } from '@mdy-json-editor/core';
import { TreeTable } from './TreeTable.js';

const schema = `{
  "openapi": "3.0.0",
  "components": {
    "schemas": {
      "Pet": {
        "type": "object",
        "properties": {
          "id": { "type": "integer", "format": "int64", "default": 7 },
          "name": { "type": "string" },
          "status": { "type": "string", "enum": ["available", "sold"] }
        }
      }
    }
  }
}`;

function mount(source = schema) {
  const editor = createEditor({ text: source });
  editor.expandAll();
  const errors: string[] = [];
  const { container } = render(<TreeTable editor={editor} confirm={() => true} onError={m => errors.push(m)} />);
  const tree = container.querySelector('[role="treegrid"]') as HTMLElement;
  fireEvent.focus(tree);
  return { editor, container, tree, errors };
}

const headers = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('.jte-header [role="columnheader"]')).map(e => e.textContent);
const rowByKey = (container: HTMLElement, key: string) =>
  Array.from(container.querySelectorAll('[role="row"]')).find(r => r.querySelector('.jte-key-text')?.textContent === key) as HTMLElement | undefined;
const cell = (row: HTMLElement, column: string) => row.querySelector(`[data-column="${column}"]`) as HTMLElement;

it('shows Format, Enum and Default columns only for schema documents', () => {
  const { container } = mount();
  expect(headers(container)).toEqual(['key', 'type', 'value', 'required', 'format', 'enum', 'default']);

  const data = mount('{"a": {"type": "string", "format": "email"}}');
  expect(headers(data.container)).toEqual(['key', 'type', 'value']);
});

it('toggles required[] from the Required column', () => {
  const { editor, container } = mount();
  const name = rowByKey(container, 'name')!;
  const box = cell(name, 'required').querySelector('input[type="checkbox"]') as HTMLInputElement;
  expect(box).toBeTruthy();
  expect(box.checked).toBe(false);
  fireEvent.click(box);
  // В тестовом документе required не было — массив создаётся с именем.
  expect(editor.text).toMatch(/"required":\s*\[\s*"name"\s*\]/);
  expect(box.checked).toBe(true);
  // один undo убирает добавление
  expect(editor.undo()).toBe(true);
  expect(editor.text).not.toContain('"required"');
});

it('renders the annotation values of a property row', () => {
  const { container } = mount();
  const id = rowByKey(container, 'id')!;
  expect(cell(id, 'format').textContent).toBe('int64');
  expect(cell(id, 'default').textContent).toBe('7');
  const status = rowByKey(container, 'status')!;
  expect(cell(status, 'enum').textContent).toBe('available, sold');
  // у не-свойств ячейки пустые
  const pet = rowByKey(container, 'Pet')!;
  expect(cell(pet, 'format').textContent).toBe('');
});

it('edits format and enum in place and keeps the rest of the text', () => {
  const { editor, container, tree } = mount();
  const name = rowByKey(container, 'name')!;
  fireEvent.mouseDown(cell(name, 'format'));
  fireEvent.keyDown(tree, { key: 'Enter' });
  const input = screen.getByLabelText('Format');
  fireEvent.change(input, { target: { value: 'email' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(editor.text).toContain('"name": { "type": "string", "format": "email" }');
  expect(editor.text).toContain('"format": "int64"');

  // enum: создание ключа одним шагом и отмена одним undo
  const nameRow = rowByKey(container, 'name')!;
  fireEvent.mouseDown(cell(nameRow, 'enum'));
  fireEvent.keyDown(tree, { key: 'Enter' });
  const enumInput = screen.getByLabelText('Enum');
  fireEvent.change(enumInput, { target: { value: 'a, b' } });
  fireEvent.keyDown(enumInput, { key: 'Enter' });
  expect(editor.text).toContain('"enum": ["a", "b"]');
  expect(editor.undo()).toBe(true);
  expect(editor.text).not.toContain('"enum": ["a", "b"]');
});

it('edits default by the property type and refuses non-scalar properties', () => {
  const { editor, container, tree, errors } = mount();
  const name = rowByKey(container, 'name')!;
  fireEvent.mouseDown(cell(name, 'default'));
  fireEvent.keyDown(tree, { key: 'Enter' });
  const input = screen.getByLabelText('Value');
  fireEvent.change(input, { target: { value: 'Ann' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(editor.text).toContain('"name": { "type": "string", "default": "Ann" }');

  // integer: нечисловой ввод отклоняется с сообщением
  const id = rowByKey(container, 'id')!;
  fireEvent.mouseDown(cell(id, 'default'));
  fireEvent.keyDown(tree, { key: 'Enter' });
  const idInput = screen.getByLabelText('Value');
  fireEvent.change(idInput, { target: { value: 'abc' } });
  fireEvent.keyDown(idInput, { key: 'Enter' });
  expect(idInput.getAttribute('aria-invalid')).toBe('true');
  expect(editor.text).toContain('"default": 7');
  fireEvent.keyDown(idInput, { key: 'Escape' });
});

it('hides the schema columns when the document stops being a schema', () => {
  const { editor, container } = mount();
  expect(headers(container)).toContain('format');
  act(() => {
    editor.setText('{"a": 1}');
  });
  expect(headers(container)).toEqual(['key', 'type', 'value']);
});

it('shows the last valid table while the text has syntax errors', () => {
  const { editor, container } = mount();
  const before = headers(container);
  act(() => {
    editor.setText('{"openapi": "3.0.0", "components": {');
  });
  expect(editor.valid).toBe(false);
  expect(headers(container)).toEqual(before);
  expect(rowByKey(container, 'Pet')).toBeTruthy();
});
