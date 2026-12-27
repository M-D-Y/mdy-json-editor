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
import { JsonFieldDialog } from './JsonFieldDialog.js';

const text = '{"a": 1, "b": "x"}';

function mount(overrides: Partial<React.ComponentProps<typeof JsonFieldDialog>> = {}) {
  const onChange = vi.fn();
  const onClose = vi.fn();
  const utils = render(
    <JsonFieldDialog open value={text} onChange={onChange} onClose={onClose} title="Edit config" {...overrides} />,
  );
  return { ...utils, onChange, onClose };
}

/** Правка значения через модель окна: открывает редактор ячейки и вводит текст. */
function editValue(container: HTMLElement, key: string, next: string) {
  const rows = Array.from(container.querySelectorAll('.jte-row'));
  const row = rows.find(r => r.querySelector('.jte-key-text')?.textContent === key) as HTMLElement;
  const valueCell = row.querySelector('[data-column="value"]') as HTMLElement;
  fireEvent.mouseDown(valueCell);
  fireEvent.keyDown(container.querySelector('[role="treegrid"]') as HTMLElement, { key: 'Enter' });
  const input = screen.getByLabelText('Value');
  fireEvent.change(input, { target: { value: next } });
  fireEvent.keyDown(input, { key: 'Enter' });
}

it('renders a modal dialog with the field and the action buttons', () => {
  const { container } = mount();
  const dialog = screen.getByRole('dialog', { name: 'Edit config' });
  expect(dialog.getAttribute('aria-modal')).toBe('true');
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Apply' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'OK' })).toBeTruthy();
  expect(container.querySelectorAll('.jte-row').length).toBeGreaterThan(0);
});

it('Apply passes the text and keeps the dialog open', () => {
  const { container, onChange, onClose } = mount();
  editValue(container, 'a', '2');
  fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
  expect(onChange).toHaveBeenCalledWith('{"a": 2, "b": "x"}');
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByRole('dialog')).toBeTruthy();
  expect(screen.getByText('No changes')).toBeTruthy();
});

it('OK passes the text and closes the dialog', () => {
  const { container, onChange, onClose } = mount();
  editValue(container, 'a', '3');
  fireEvent.click(screen.getByRole('button', { name: 'OK' }));
  expect(onChange).toHaveBeenCalledWith('{"a": 3, "b": "x"}');
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('Cancel, Escape and the backdrop close without passing the text', () => {
  const first = mount();
  editValue(first.container, 'a', '9');
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(first.onChange).not.toHaveBeenCalled();
  expect(first.onClose).toHaveBeenCalledTimes(1);
  first.unmount();

  const second = mount();
  editValue(second.container, 'a', '9');
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(second.onChange).not.toHaveBeenCalled();
  expect(second.onClose).toHaveBeenCalledTimes(1);
  second.unmount();

  const third = mount();
  editValue(third.container, 'a', '9');
  fireEvent.mouseDown(third.container.querySelector('.jte-dialog-backdrop') as HTMLElement);
  expect(third.onChange).not.toHaveBeenCalled();
  expect(third.onClose).toHaveBeenCalledTimes(1);
});

it('blocks Apply and OK while the text has syntax errors', () => {
  // Текстовый вид даёт доступ к модели окна: вносим синтаксическую ошибку.
  let dialogEditor: { setText: (text: string) => void } | null = null;
  const { onChange } = mount({
    allowTextToggle: true,
    textRenderer: editor => {
      dialogEditor = editor;
      return <div>text view</div>;
    },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Text' }));
  act(() => dialogEditor!.setText('{"a": , }'));
  const apply = screen.getByRole('button', { name: 'Apply' }) as HTMLButtonElement;
  const ok = screen.getByRole('button', { name: 'OK' }) as HTMLButtonElement;
  expect(apply.disabled).toBe(true);
  expect(ok.disabled).toBe(true);
  expect(screen.getByRole('status').textContent).toBe('Fix the syntax errors to save.');
  fireEvent.click(apply);
  fireEvent.click(ok);
  expect(onChange).not.toHaveBeenCalled();
  // После исправления кнопки снова доступны.
  act(() => dialogEditor!.setText('{"a": 5, }'));
  expect((screen.getByRole('button', { name: 'Apply' }) as HTMLButtonElement).disabled).toBe(false);
});

it('shows only Close in read-only mode and never passes the text', () => {
  const { container, onChange, onClose } = mount({ readOnly: true });
  expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'OK' })).toBeNull();
  // Панель действий в режиме просмотра — только разворот и сворачивание (§8).
  const toolbar = Array.from(container.querySelectorAll('.jte-toolbar .jte-tool')).map(b => b.textContent);
  expect(toolbar).toEqual(['Expand all', 'Collapse all']);
  const close = screen.getByRole('button', { name: 'Close' });
  // правка ячейки в режиме просмотра не открывается
  const rows = Array.from(container.querySelectorAll('.jte-row'));
  const row = rows.find(r => r.querySelector('.jte-key-text')?.textContent === 'a') as HTMLElement;
  fireEvent.mouseDown(row.querySelector('[data-column="value"]') as HTMLElement);
  fireEvent.keyDown(container.querySelector('[role="treegrid"]') as HTMLElement, { key: 'Enter' });
  expect(screen.queryByLabelText('Value')).toBeNull();
  fireEvent.click(close);
  expect(onChange).not.toHaveBeenCalled();
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('returns focus to the opener when closed', () => {
  const opener = document.createElement('button');
  opener.textContent = 'Open';
  document.body.appendChild(opener);
  opener.focus();
  const onChange = vi.fn();
  const onClose = vi.fn();
  const { rerender } = render(<JsonFieldDialog open value={text} onChange={onChange} onClose={onClose} />);
  rerender(<JsonFieldDialog open={false} value={text} onChange={onChange} onClose={onClose} />);
  expect(document.activeElement).toBe(opener);
  opener.remove();
});

it('keeps Tab inside the dialog', () => {
  mount();
  const dialog = screen.getByRole('dialog');
  const buttons = Array.from(dialog.querySelectorAll('button'));
  const last = buttons[buttons.length - 1];
  last.focus();
  fireEvent.keyDown(document, { key: 'Tab' });
  expect(dialog.contains(document.activeElement)).toBe(true);
  const first = buttons[0];
  first.focus();
  fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
  expect(dialog.contains(document.activeElement)).toBe(true);
});
