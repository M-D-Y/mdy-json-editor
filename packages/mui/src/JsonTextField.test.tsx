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
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { JsonTextField } from './JsonTextField.js';
import { JsonInputDialog } from './JsonInputDialog.js';
import { themeVars } from './themeVars.js';

const text = '{"a": 1, "b": "x"}';

function mount(ui: React.ReactElement, mode: 'light' | 'dark' = 'light', palette?: object) {
  const theme = createTheme({ palette: { mode, ...palette } });
  return render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);
}

it('renders a TextField-like control with label, summary and helper text', () => {
  mount(<JsonTextField value={text} label="Config" helperText="YAML or JSON" />);
  expect(screen.getByText('Config')).toBeTruthy();
  expect((screen.getByLabelText('Config (read-only summary)') as HTMLInputElement).value).toBe('JSON · 1 line');
  expect(screen.getByText('YAML or JSON')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy();
});

it('shows an error and helper text like TextField', () => {
  mount(<JsonTextField value={text} label="Config" error="Broken" />);
  expect(screen.getByText('Broken')).toBeTruthy();
  expect(document.querySelector('.Mui-error')).toBeTruthy();
});

it('opens the dialog and passes the edited text through onChange', () => {
  const onChange = vi.fn();
  mount(<JsonTextField value={text} label="Config" onChange={onChange} />);
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  const dialog = screen.getByRole('dialog');
  expect(within(dialog).getByText('Config')).toBeTruthy();
  // правка значения через таблицу окна
  const rows = Array.from(dialog.querySelectorAll('.jte-row'));
  const row = rows.find(r => r.querySelector('.jte-key-text')?.textContent === 'a') as HTMLElement;
  fireEvent.mouseDown(row.querySelector('[data-column="value"]') as HTMLElement);
  fireEvent.keyDown(dialog.querySelector('[role="treegrid"]') as HTMLElement, { key: 'Enter' });
  const input = screen.getByLabelText('Value');
  fireEvent.change(input, { target: { value: '2' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'OK' }));
  expect(onChange).toHaveBeenCalledWith('{"a": 2, "b": "x"}');
});

it('opens a read-only dialog with a single Close button', async () => {
  const onChange = vi.fn();
  mount(<JsonTextField value={text} label="Config" onChange={onChange} readOnly />);
  fireEvent.click(screen.getByRole('button', { name: 'View' }));
  const dialog = screen.getByRole('dialog');
  expect(within(dialog).queryByRole('button', { name: 'Apply' })).toBeNull();
  expect(within(dialog).queryByRole('button', { name: 'OK' })).toBeNull();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
  // MUI Dialog закрывается с анимацией: ждём, пока он уйдёт из доступного дерева.
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(onChange).not.toHaveBeenCalled();
});

it('disables the control when disabled', () => {
  mount(<JsonTextField value={text} label="Config" disabled />);
  expect((screen.getByRole('button', { name: 'Edit' }) as HTMLButtonElement).disabled).toBe(true);
});

it('JsonInputDialog opens the field dialog from its own button', () => {
  const onChange = vi.fn();
  mount(<JsonInputDialog value={text} onChange={onChange} title="Edit config" />);
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  expect(screen.getByRole('dialog', { name: 'Edit config' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('maps the MUI theme to the field variables', () => {
  const light = themeVars(createTheme({ palette: { mode: 'light', primary: { main: '#123456' } } }));
  expect(light['--jte-bg']).toBeTruthy();
  expect(light['--jte-accent']).toBe('#123456');
  expect(light['--jte-on-accent']).toBe('#ffffff');
  const dark = themeVars(createTheme({ palette: { mode: 'dark', primary: { main: '#ffcc00' } } }));
  expect(dark['--jte-fg']).not.toBe(light['--jte-fg']);
  // светлый акцент — тёмный текст на кнопке
  expect(dark['--jte-on-accent']).toBe('#000000');
});

it('applies the theme variables to the field container', () => {
  const { container } = mount(<JsonTextField value={text} label="Config" />, 'dark');
  const root = container.querySelector('[data-jte-mui="text-field"]') as HTMLElement;
  expect(root.style.getPropertyValue('--jte-bg')).toBeTruthy();
  expect(root.style.getPropertyValue('--jte-fg')).toBeTruthy();
});
