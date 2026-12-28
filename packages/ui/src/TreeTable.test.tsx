// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

it('shows a depth bar for nested rows and highlights ancestors of the active row', () => {
  const { container, tree } = mount();
  // У вложенных строк есть полоса глубины с цветом по уровню.
  const depthBars = Array.from(container.querySelectorAll('.jte-depth-bar')).map(e => e.className);
  expect(depthBars.some(c => c.includes('jte-depth-1'))).toBe(true);
  expect(depthBars.some(c => c.includes('jte-depth-2'))).toBe(true);
  // Переходим на c (глубже): предки root и b подсвечиваются как on-path.
  fireEvent.keyDown(tree, { key: 'ArrowDown' });
  fireEvent.keyDown(tree, { key: 'ArrowDown' });
  fireEvent.keyDown(tree, { key: 'ArrowDown' });
  expect(activeKey(container)).toBe('c');
  const onPath = Array.from(container.querySelectorAll('.jte-row-on-path .jte-key-text')).map(e => e.textContent);
  expect(onPath).toContain('b');
  expect(onPath).toContain('(root)');
});

it('finds a value, counts matches and reveals collapsed ancestors', async () => {
  const { container, tree } = mount('{"a": {"b": {"c": "needle"}}}');
  fireEvent.keyDown(tree, { key: 'f', ctrlKey: true });
  const search = screen.getByLabelText('Find in document');
  fireEvent.change(search, { target: { value: 'needle' } });
  await new Promise(resolve => setTimeout(resolve, 200));
  expect(screen.getByText('1 found')).toBeTruthy();
  fireEvent.keyDown(search, { key: 'Enter' });
  // Предки развёрнуты, совпадение подсвечено.
  expect(container.querySelector('.jte-row-match-current')).toBeTruthy();
  expect(Array.from(container.querySelectorAll('.jte-key-text')).map(e => e.textContent)).toContain('c');
});

it('keeps indent guides and the node stem on one 16px grid', () => {
  const { container } = mount('{"a": {"b": {"c": 1}}, "leaf": 2}');
  // guides и branch — внутри одного блока без gap.
  const wrap = container.querySelector('.jte-indent-wrap') as HTMLElement;
  expect(wrap).toBeTruthy();
  expect(wrap.querySelector('.jte-indent-branch')).toBeTruthy();
  // guides/branch и колонка стрелки лежат в одном .jte-leading без gap.
  const leading = wrap.closest('.jte-leading') as HTMLElement;
  expect(leading).toBeTruthy();
  expect(leading.querySelector('.jte-toggle-inline')).toBeTruthy();
  // Стебель раскрытого узла: 8 (padding) + depth * 16 + 8 (центр колонки стрелки).
  const stem = container.querySelector('.jte-indent-stem') as HTMLElement;
  expect(stem).toBeTruthy();
  const depth = Number(stem.closest('[role="row"]')!.getAttribute('aria-level')) - 1;
  expect(stem.style.left).toBe(`${8 + depth * 16 + 8}px`);
  // У листьев колонка стрелки — пустой спейсер, иконки и ключи соседей выровнены.
  const leaves = Array.from(container.querySelectorAll('[role="row"]')).filter(
    row => !row.querySelector('.jte-toggle') && row.querySelector('.jte-key-text'),
  );
  expect(leaves.length).toBeGreaterThan(0);
  expect(leaves.every(row => row.querySelector('.jte-toggle-spacer'))).toBe(true);
  // Разделитель начинается после отступа и колонки стрелки.
  const sep = container.querySelector('.jte-row-sep') as HTMLElement;
  expect(sep).toBeTruthy();
  const sepDepth = Number(sep.closest('[role="row"]')!.getAttribute('aria-level')) - 1;
  expect(sep.style.left).toBe(`${8 + sepDepth * 16 + 16}px`);
  // Полоса глубины — в строке (правый край окна), а не в ячейке ключа.
  expect(container.querySelector('.jte-row .jte-depth-bar')).toBeTruthy();
  expect(container.querySelector('[data-column="key"] .jte-depth-bar')).toBeNull();
});

it('filters rows by type, depth and path prefix with a reset banner', () => {
  const { container } = mount('{"name": "user", "age": 25, "tags": ["a", "b"], "address": {"city": "Berlin"}}');
  fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
  const keyTexts = () => Array.from(container.querySelectorAll('.jte-row .jte-key-text')).map(e => e.textContent);
  // Фильтр по типу: остаются строки и их предки.
  fireEvent.click(screen.getByRole('checkbox', { name: /string/ }));
  expect(keyTexts()).toContain('name');
  expect(keyTexts()).toContain('city');
  expect(keyTexts()).not.toContain('age');
  expect(screen.getByRole('status').textContent).toContain('Showing');
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
  expect(keyTexts()).toContain('age');
  // Фильтр по глубине.
  fireEvent.change(screen.getByLabelText('Maximum depth'), { target: { value: '1' } });
  expect(keyTexts()).not.toContain('city');
  expect(keyTexts()).toContain('name');
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
  // Фильтр по префиксу пути.
  fireEvent.change(screen.getByLabelText('Path prefix'), { target: { value: 'address' } });
  expect(keyTexts()).toContain('address');
  expect(keyTexts()).toContain('city');
  expect(keyTexts()).not.toContain('name');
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

it('zebras rows by parent: one parent has one background, groups alternate', () => {
  const { container } = mount('{"a": {"x": 1, "y": 2}, "b": {"z": 3}, "c": {"w": 4}}');
  const zebraKeys = () => Array.from(container.querySelectorAll('.jte-row-zebra .jte-key-text')).map(e => e.textContent);
  // Дети a (x, y) и дети c (w) — в зебре; дети b (z) и верхний уровень (a, b, c) — без зебры.
  expect(zebraKeys()).toEqual(['x', 'y', 'w']);
  const rows = Array.from(container.querySelectorAll('.jte-row'));
  const rowOf = (key: string) => rows.find(r => r.querySelector('.jte-key-text')?.textContent === key)!;
  expect(rowOf('x').classList.contains('jte-row-zebra')).toBe(true);
  expect(rowOf('y').classList.contains('jte-row-zebra')).toBe(true);
  expect(rowOf('z').classList.contains('jte-row-zebra')).toBe(false);
  expect(rowOf('a').classList.contains('jte-row-zebra')).toBe(false);
});

it('mutes array indices and keeps the full key in the tooltip', () => {
  const longKey = 'aVeryLongPropertyNameThatIsClippedInTheColumn';
  const { container } = mount(`{"${longKey}": 1, "list": [2, 3]}`);
  const keyCells = Array.from(container.querySelectorAll('.jte-key-text'));
  const key = keyCells.find(e => e.textContent === longKey) as HTMLElement;
  expect(key.getAttribute('title')).toBe(longKey);
  expect(key.classList.contains('jte-key-index')).toBe(false);
  const idx = keyCells.find(e => e.textContent === '[0]') as HTMLElement;
  expect(idx.classList.contains('jte-key-index')).toBe(true);
  expect(idx.getAttribute('title')).toBe('[0]');
});

it('resizes columns with the separator, keyboard and double-click reset', () => {
  const { container } = mount();
  const handle = screen.getByRole('separator', { name: 'Resize key column' });
  const rowTemplate = () => (container.querySelector('.jte-row') as HTMLElement).style.gridTemplateColumns;
  const headerTemplate = () => (container.querySelector('.jte-header') as HTMLElement).style.gridTemplateColumns;
  // В jsdom getBoundingClientRect даёт 800px: тянем влево на 500px → 300px.
  fireEvent.pointerDown(handle, { button: 0, clientX: 500 });
  fireEvent.pointerMove(window, { clientX: 0 });
  fireEvent.pointerUp(window);
  expect(rowTemplate()).toContain('300px');
  expect(headerTemplate()).toContain('300px');
  // Клавиатура: шаг 8px.
  fireEvent.keyDown(handle, { key: 'ArrowRight' });
  expect(rowTemplate()).toContain('308px');
  // Ниже 160px колонка не сжимается.
  fireEvent.pointerDown(handle, { button: 0, clientX: 500 });
  fireEvent.pointerMove(window, { clientX: -500 });
  fireEvent.pointerUp(window);
  expect(rowTemplate()).toContain('160px');
  // Двойной клик возвращает ширину по умолчанию.
  fireEvent.doubleClick(handle);
  expect(rowTemplate()).toContain('minmax(200px, 320px)');
});

it('shows List/Table as a row overlay without an actions column', () => {
  const { container } = mount();
  const headers = Array.from(container.querySelectorAll('.jte-header [role="columnheader"]')).map(e => e.textContent);
  expect(headers).toEqual(['key', 'type', 'value']);
  expect(container.querySelector('.jte-header [data-column="actions"]')).toBeNull();
  const row = Array.from(container.querySelectorAll('.jte-row')).find(r => r.querySelector('.jte-key-text')?.textContent === 'list')!;
  const overlay = row.querySelector('.jte-mode-overlay') as HTMLElement;
  expect(overlay).toBeTruthy();
  expect(overlay.getAttribute('aria-label')).toBe('Show the array as');
  expect(within(overlay).getByRole('button', { name: 'List' })).toBeTruthy();
  expect(within(overlay).getByRole('button', { name: 'Table' })).toBeTruthy();
  expect(row.querySelector('[data-column="actions"]')).toBeNull();
  expect(row.style.gridTemplateColumns).not.toContain('128px');
});

it('toggles compact density with 26px rows and remembers the choice', () => {
  const first = render(<TreeTable editor={createEditor({ text })} />);
  const rowHeight = (container: HTMLElement) => (container.querySelector('.jte-row') as HTMLElement).style.height;
  expect(rowHeight(first.container)).toBe('30px');
  const compact = screen.getByRole('button', { name: 'Compact' });
  expect(compact.getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(compact);
  expect(compact.getAttribute('aria-pressed')).toBe('true');
  expect(rowHeight(first.container)).toBe('26px');
  expect(first.container.querySelector('.jte-table')?.classList.contains('jte-compact')).toBe(true);
  expect(window.localStorage.getItem('mdy-json-editor.density')).toBe('compact');
  first.unmount();
  // Выбор запоминается между сессиями.
  const second = render(<TreeTable editor={createEditor({ text })} />);
  expect(rowHeight(second.container)).toBe('26px');
  expect(screen.getByRole('button', { name: 'Compact' }).getAttribute('aria-pressed')).toBe('true');
  // Повторное нажатие возвращает обычную плотность.
  fireEvent.click(screen.getByRole('button', { name: 'Compact' }));
  expect(rowHeight(second.container)).toBe('30px');
});

it('copies the path and value from the row context menu', () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  const { container } = mount();
  const rowOf = (key: string) =>
    Array.from(container.querySelectorAll('.jte-row')).find(r => r.querySelector('.jte-key-text')?.textContent === key) as HTMLElement;
  fireEvent.contextMenu(rowOf('b'));
  expect(screen.getByRole('menu')).toBeTruthy();
  fireEvent.click(screen.getByRole('menuitem', { name: 'Copy path' }));
  expect(writeText).toHaveBeenLastCalledWith('$.b');
  expect(screen.queryByRole('menu')).toBeNull();
  fireEvent.contextMenu(rowOf('a'));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Copy value' }));
  expect(writeText).toHaveBeenLastCalledWith('1');
  fireEvent.contextMenu(rowOf('b'));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Copy value' }));
  expect(writeText).toHaveBeenLastCalledWith('{"c": {"d": 2}}');
  // Escape закрывает меню.
  fireEvent.contextMenu(rowOf('b'));
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('menu')).toBeNull();
});

it('shows the maximum subtree depth for containers', () => {
  let value = '1';
  for (let i = 0; i < 10; i++) value = `{"k${i}": ${value}}`;
  const { container } = mount(`{"storeStructure": ${value}}`);
  const row = Array.from(container.querySelectorAll('.jte-row')).find(
    r => r.querySelector('.jte-key-text')?.textContent === 'storeStructure',
  )!;
  expect(row.querySelector('.jte-depth-badge')?.textContent).toBe('depth: 11');
});

it('keeps the path and the collapsed heading when an ancestor of the active row is collapsed', () => {
  const editor = createEditor({ text });
  const onActiveChange = vi.fn();
  const { container } = render(<TreeTable editor={editor} onActiveChange={onActiveChange} />);
  const tree = container.querySelector('[role="treegrid"]') as HTMLElement;
  fireEvent.focus(tree);
  // root → a → b → c: выбираем c (глубина 2), затем сворачиваем b.
  fireEvent.keyDown(tree, { key: 'ArrowDown' });
  fireEvent.keyDown(tree, { key: 'ArrowDown' });
  fireEvent.keyDown(tree, { key: 'ArrowDown' });
  expect(activeKey(container)).toBe('c');
  const rowB = Array.from(container.querySelectorAll('.jte-row')).find(
    row => row.querySelector('.jte-key-text')?.textContent === 'b',
  )!;
  const bId = editor.getRows().find(row => row.key === 'b')!.id;
  fireEvent.click(rowB.querySelector('.jte-toggle') as HTMLElement);
  // Выделение на свёрнутом b: путь (root → b) подсвечен, строка показывает превью.
  expect(activeKey(container)).toBe('b');
  expect(onActiveChange).toHaveBeenLastCalledWith(bId);
  const activeRow = container.querySelector('.jte-row-active') as HTMLElement;
  expect(activeRow.getAttribute('aria-expanded')).toBe('false');
  expect(activeRow.querySelector('.jte-preview-btn')?.textContent).toContain('{c}');
  const onPath = Array.from(container.querySelectorAll('.jte-row-on-path .jte-key-text')).map(e => e.textContent);
  expect(onPath).toContain('(root)');
});

it('expands to a level N and collapses deeper nodes', () => {
  const { container } = mount('{"a": {"b": {"c": {"d": 1}}}, "x": 2}');
  fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
  const levels = () => Array.from(container.querySelectorAll('.jte-row')).map(r => Number(r.getAttribute('aria-level')));
  fireEvent.change(screen.getByLabelText('Expand to level'), { target: { value: '3' } });
  // Развёрнуты узлы с depth < 3: видны c (уровень 4), но не d; свёрнутые ветви скрывают потомков.
  expect(levels()).toEqual([1, 2, 3, 4, 2]);
  fireEvent.change(screen.getByLabelText('Expand to level'), { target: { value: '1' } });
  // Развёрнут только корень: видны a и x, внутренности a свёрнуты.
  expect(levels()).toEqual([1, 2, 2]);
});

it('keeps density and column widths in Electron settings instead of localStorage', async () => {
  const writeSettings = vi.fn().mockResolvedValue({});
  const readSettings = vi.fn().mockResolvedValue({
    yamlParser: 'yaml',
    theme: 'light',
    density: 'compact',
    columnWidths: { key: 300 },
  });
  (window as unknown as { electronAPI?: unknown }).electronAPI = { readSettings, writeSettings };
  const { container } = render(<TreeTable editor={createEditor({ text })} />);
  // Настройки приходят асинхронно через preload; localStorage при этом не трогаем.
  await waitFor(() => expect((container.querySelector('.jte-row') as HTMLElement).style.height).toBe('26px'));
  await waitFor(() =>
    expect((container.querySelector('.jte-row') as HTMLElement).style.gridTemplateColumns).toContain('300px'),
  );
  expect(window.localStorage.getItem('mdy-json-editor.density')).toBeNull();
  expect(window.localStorage.getItem('mdy-json-editor.column-widths')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Compact' }));
  await waitFor(() => expect(writeSettings).toHaveBeenCalledWith({ density: 'comfortable' }));
});

it('draws an ancestor guide only while there are later siblings at that level', () => {
  const rowOf = (container: HTMLElement, key: string) =>
    Array.from(container.querySelectorAll('.jte-row')).find(
      r => r.querySelector('.jte-key-text')?.textContent === key,
    ) as HTMLElement;
  const guideLines = (container: HTMLElement, key: string) =>
    Array.from(rowOf(container, key).querySelectorAll('.jte-indent-guide-line')).map(
      el => (el as HTMLElement).style.left,
    );

  // address — последний ребёнок корня и раскрыт: под ним (city, zip) линия уровня root не продолжается.
  const single = mount('{"address": {"city": "Berlin", "zip": "10115"}}');
  expect(single.container.querySelectorAll('.jte-indent-guide-line').length).toBe(0);
  expect(rowOf(single.container, 'address').querySelector('.jte-indent-branch-last')).toBeTruthy();
  expect(guideLines(single.container, 'city')).toEqual([]);
  expect(guideLines(single.container, 'zip')).toEqual([]);

  // Если после address есть ещё поле, линия уровня root продолжается на потомках address.
  const withSibling = mount('{"address": {"city": "Berlin", "zip": "10115"}, "name": "x"}');
  expect(guideLines(withSibling.container, 'city')).toEqual(['8px']);
  expect(guideLines(withSibling.container, 'zip')).toEqual(['8px']);

  // Три уровня: a не последний (есть x) — его линия идёт на c/d; b — последний ребёнок a, линия уровня a не идёт.
  const editor = createEditor({ text: '{"a": {"b": {"c": 1, "d": 2}}, "x": 3}' });
  const { container } = render(<TreeTable editor={editor} />);
  act(() => editor.expandAll());
  expect(guideLines(container, 'c')).toEqual(['8px']);
  expect(guideLines(container, 'd')).toEqual(['8px']);
});
