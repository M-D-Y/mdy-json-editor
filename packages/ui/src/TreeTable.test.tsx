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

// root(a, b(c(d)), list[1, 2])
const text = '{"a": 1, "b": {"c": {"d": 2}}, "list": [1, 2]}';

const activeKey = (container: HTMLElement): string | null | undefined =>
  container.querySelector('.jte-row-active .jte-key-text')?.textContent;
const activeColumn = (container: HTMLElement): string | null | undefined =>
  container.querySelector('.jte-cell-active')?.getAttribute('data-column');
const activeExpanded = (container: HTMLElement): string | null | undefined =>
  container.querySelector('.jte-row-active')?.getAttribute('aria-expanded');

function mount(textValue = text) {
  const editor = createEditor({ text: textValue });
  const { container } = render(<TreeTable editor={editor} />);
  const tree = container.querySelector('[role="treegrid"]') as HTMLElement;
  fireEvent.focus(tree);
  return { editor, container, tree };
}

it('renders rows to the default depth and toggles a node on click', () => {
  const { container } = mount();
  // корень, a, b, c (свёрнут), list, [0], [1]
  expect(container.querySelectorAll('.jte-row').length).toBe(7);
  // свёрнут только c
  fireEvent.click(screen.getAllByRole('button', { name: 'Expand' })[0]);
  expect(container.querySelectorAll('.jte-row').length).toBe(8);
  // после разворота кнопки «Collapse»: корень, b, c, list
  fireEvent.click(screen.getAllByRole('button', { name: 'Collapse' })[2]);
  expect(container.querySelectorAll('.jte-row').length).toBe(7);
});

it('moves the active cell with the keyboard', () => {
  const { container, tree } = mount();
  expect(activeKey(container)).toBe('(root)');
  expect(activeColumn(container)).toBe('key');
  fireEvent.keyDown(tree, { key: 'ArrowDown' });
  expect(activeKey(container)).toBe('a');
  fireEvent.keyDown(tree, { key: 'Tab' });
  expect(activeColumn(container)).toBe('type');
  fireEvent.keyDown(tree, { key: 'ArrowDown' });
  expect(activeKey(container)).toBe('b');
  // b развёрнут по умолчанию
  fireEvent.keyDown(tree, { key: 'ArrowLeft' });
  expect(activeExpanded(container)).toBe('false');
  fireEvent.keyDown(tree, { key: 'ArrowRight' });
  expect(activeExpanded(container)).toBe('true');
  // повторная стрелка вправо ведёт к первому ребёнку
  fireEvent.keyDown(tree, { key: 'ArrowRight' });
  expect(activeKey(container)).toBe('c');
  // c — лист: стрелка влево ведёт к родителю
  fireEvent.keyDown(tree, { key: 'ArrowLeft' });
  expect(activeKey(container)).toBe('b');
  fireEvent.keyDown(tree, { key: 'End' });
  expect(activeKey(container)).toBe('[1]');
  fireEvent.keyDown(tree, { key: 'Home' });
  expect(activeKey(container)).toBe('(root)');
});

it('expands or collapses a subtree with modifier keys', () => {
  const { editor, container } = mount();
  const root = editor.getRows()[0];
  // Модель меняется вне обработчика React — перерисовку запускаем явно.
  act(() => editor.collapse(root.id));
  expect(container.querySelectorAll('.jte-row').length).toBe(1);
  fireEvent.click(screen.getByRole('button', { name: 'Expand' }), { ctrlKey: true });
  // в документе 8 узлов
  expect(container.querySelectorAll('.jte-row').length).toBe(8);
  // сворачиваем b вместе с потомками
  fireEvent.click(screen.getAllByRole('button', { name: 'Collapse' })[1], { shiftKey: true });
  expect(container.querySelectorAll('.jte-row').length).toBe(6);
});

it('requests editing with Enter and passes a typed character', () => {
  const calls: [string, string, string | undefined][] = [];
  const editor = createEditor({ text });
  const { container } = render(<TreeTable editor={editor} onEditStart={(id, col, ch) => calls.push([id, col, ch])} />);
  const tree = container.querySelector('[role="treegrid"]') as HTMLElement;
  fireEvent.focus(tree);
  fireEvent.keyDown(tree, { key: 'Enter' });
  fireEvent.keyDown(tree, { key: 'x' });
  expect(calls.length).toBe(2);
  expect(calls[0][2]).toBeUndefined();
  expect(calls[1][2]).toBe('x');
});

it('undoes and redoes with keyboard shortcuts', () => {
  const { editor, tree } = mount();
  const node = editor.getRows().find(r => r.key === 'a')!;
  editor.setValue(node.id, { kind: 'value', valueType: 'integer', value: 5 });
  fireEvent.keyDown(tree, { key: 'z', ctrlKey: true });
  expect(editor.text).toBe(text);
  fireEvent.keyDown(tree, { key: 'y', ctrlKey: true });
  expect(editor.text).toContain('"a": 5');
});

it('shows an empty message for an empty document', () => {
  render(<TreeTable editor={createEditor({ text: '' })} emptyText="Nothing here" />);
  expect(screen.getByText('Nothing here')).toBeTruthy();
});
