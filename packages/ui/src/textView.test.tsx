// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { expect, it, vi } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRef } from 'react';
import { act, fireEvent, render, screen } from './test-rtl.js';
import { EditorView } from '@codemirror/view';
import { createEditor } from '@mdy-json-editor/core';
import { EmbeddedJsonField, type TextViewHandle } from './index.js';
import { CodeEditor, errorMarks, type CodeEditorHandle } from './text/index.js';

it('maps error diagnostics to mark ranges', () => {
  const marks = errorMarks([
    { severity: 'error', message: 'Bad', line: 1, column: 4, offset: 3, length: 2 },
    { severity: 'warning', message: 'Hm', line: 2, column: 1, offset: 5, length: 1 },
  ]);
  expect(marks).toEqual([{ from: 3, to: 5, message: 'Bad (1:4)' }]);
});

it('renders the model text and follows model changes', () => {
  const editor = createEditor({ text: '{"a": 1}' });
  const { container } = render(<CodeEditor editor={editor} />);
  const content = container.querySelector('.cm-content') as HTMLElement;
  expect(content).toBeTruthy();
  expect(content.textContent).toContain('"a": 1');
  act(() => {
    editor.setText('{"a": 2}');
  });
  expect(content.textContent).toContain('"a": 2');
});

it('toggles read-only without recreating the view', () => {
  const editor = createEditor({ text: '{"a": 1}' });
  const { container, rerender } = render(<CodeEditor editor={editor} readOnly />);
  const content = container.querySelector('.cm-content') as HTMLElement;
  expect(content.getAttribute('contenteditable')).toBe('false');
  rerender(<CodeEditor editor={editor} readOnly={false} />);
  expect(content.getAttribute('contenteditable')).toBe('true');
  rerender(<CodeEditor editor={editor} readOnly />);
  expect(content.getAttribute('contenteditable')).toBe('false');
});

it('reveals a text range through the imperative handle', () => {
  const editor = createEditor({ text: '{"a": 123}' });
  const ref = createRef<CodeEditorHandle>();
  const { container } = render(<CodeEditor editor={editor} ref={ref} />);
  const content = container.querySelector('.cm-content') as HTMLElement;
  const view = EditorView.findFromDOM(content);
  expect(view).toBeTruthy();
  act(() => ref.current!.reveal(6, 3));
  expect(view!.state.selection.main.from).toBe(6);
  expect(view!.state.selection.main.to).toBe(9);
});

it('switches to the text view and requests reveal when a message is selected', async () => {
  const editor = createEditor({ text: '{"a": }' });
  expect(editor.valid).toBe(false);
  const ref = { current: { reveal: jest.fn() } } as unknown as React.RefObject<TextViewHandle | null>;
  render(
    <EmbeddedJsonField
      editor={editor}
      allowTextToggle
      textRenderer={() => <div>text view</div>}
      textViewRef={ref}
    />,
  );
  // В табличном виде видна таблица, текст не показан.
  expect(screen.queryByText('text view')).toBeNull();
  fireEvent.click(screen.getByRole('listitem'));
  expect(screen.getByText('text view')).toBeTruthy();
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(ref.current!.reveal).toHaveBeenCalledTimes(1);
  expect(ref.current!.reveal).toHaveBeenCalledWith(editor.diagnostics[0].offset, editor.diagnostics[0].length);
});

it('colors the JSON syntax from theme variables in every theme', async () => {
  // Подсветка берёт цвета из переменных темы, а не из зашитых констант.
  const source = readFileSync(resolve(process.cwd(), 'packages/ui/src/text/CodeEditor.tsx'), 'utf8');
  expect(source).toContain('var(--jte-syntax-key)');
  expect(source).toContain('var(--jte-syntax-string)');
  expect(source).toContain('var(--jte-syntax-number)');
  expect(source).toContain('var(--jte-syntax-literal)');
  expect(source).toContain('var(--jte-syntax-comment)');
  // Жёстких hex-цветов в стиле подсветки не осталось.
  const highlightBlock = source.slice(source.indexOf('HighlightStyle.define'), source.indexOf('const theme'));
  expect(highlightBlock).not.toMatch(/#[0-9a-fA-F]{6}/);
});

it('defines syntax colors for light, dark and preset themes', async () => {
  const read = (path: string) => readFileSync(resolve(process.cwd(), 'packages/ui', path), 'utf8');
  const tokens = ['key', 'string', 'number', 'literal', 'comment', 'punctuation'];
  const base = read('src/styles.css');
  const light = read('src/styles/light.css');
  const dark = read('src/styles/dark.css');
  for (const token of tokens) {
    expect(base).toContain(`--jte-syntax-${token}:`);
    expect(light).toContain(`--jte-syntax-${token}:`);
    expect(dark).toContain(`--jte-syntax-${token}:`);
  }
  // Светлая и тёмная темы дают разные цвета.
  expect(light).not.toBe(dark);
});

it('keeps dark theme lines readable (contrast >= 3:1)', async () => {
  // Линии и направляющие в тёмной теме должны быть различимы на фоне.
  const read = (path: string) => readFileSync(resolve(process.cwd(), 'packages/ui', path), 'utf8');
  const luminance = (hex: string) => {
    const h = hex.replace('#', '');
    const channel = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const r = channel(parseInt(h.slice(0, 2), 16) / 255);
    const g = channel(parseInt(h.slice(2, 4), 16) / 255);
    const b = channel(parseInt(h.slice(4, 6), 16) / 255);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: string, b: string) => {
    const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (l1 + 0.05) / (l2 + 0.05);
  };
  const dark = read('src/styles/dark.css');
  const token = (name: string) => new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(dark)?.[1] ?? '';
  const bg = token('jte-bg');
  expect(bg).toBeTruthy();
  // Направляющие, линии строк и контейнеров — не ниже 3:1.
  for (const name of ['jte-guide', 'jte-row-line-strong']) {
    expect(ratio(token(name), bg)).toBeGreaterThanOrEqual(3);
  }
  // Зебра и линии строк заметно отличаются от фона.
  expect(ratio(token('jte-zebra'), bg)).toBeGreaterThan(1.05);
  expect(ratio(token('jte-row-line'), bg)).toBeGreaterThan(1.2);
});
