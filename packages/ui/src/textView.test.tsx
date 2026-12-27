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
import { createRef } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { EditorView } from '@codemirror/view';
import { createEditor } from '@mdy-json-editor/core';
import { JsonField, type TextViewHandle } from './index.js';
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
  const ref = { current: { reveal: vi.fn() } } as unknown as React.RefObject<TextViewHandle | null>;
  render(
    <JsonField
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
