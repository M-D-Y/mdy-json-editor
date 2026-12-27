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
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useForm, Controller } from 'react-hook-form';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import Button from '@mui/material/Button';
import { JsonTextField } from './JsonTextField.js';

interface FormValues {
  config: string;
}

/** Форма react-hook-form с JsonTextField через Controller. */
function Form({ onSubmit }: { onSubmit: (values: FormValues) => void }) {
  const { control, handleSubmit, watch } = useForm<FormValues>({ defaultValues: { config: '{"a": 1}' } });
  const current = watch('config');
  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <output data-testid="current">{current}</output>
      <Controller
        name="config"
        control={control}
        render={({ field, fieldState }) => (
          <JsonTextField
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            label="Config"
            error={fieldState.error?.message}
          />
        )}
      />
      <Button type="submit">Submit</Button>
    </form>
  );
}

it('works with react-hook-form through Controller', async () => {
  const submitted: FormValues[] = [];
  render(
    <ThemeProvider theme={createTheme()}>
      <Form onSubmit={values => submitted.push(values)} />
    </ThemeProvider>,
  );
  // правка через диалог обновляет значение формы
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  const dialog = screen.getByRole('dialog');
  const rows = Array.from(dialog.querySelectorAll('.jte-row'));
  const row = rows.find(r => r.querySelector('.jte-key-text')?.textContent === 'a') as HTMLElement;
  fireEvent.mouseDown(row.querySelector('[data-column="value"]') as HTMLElement);
  fireEvent.keyDown(dialog.querySelector('[role="treegrid"]') as HTMLElement, { key: 'Enter' });
  const input = screen.getByLabelText('Value');
  fireEvent.change(input, { target: { value: '5' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'OK' }));
  await waitFor(() => expect(screen.getByTestId('current').textContent).toBe('{"a": 5}'));
  // jsdom не выполняет нативный submit по клику — отправляем форму напрямую.
  fireEvent.submit(screen.getByRole('button', { name: 'Submit' }).closest('form') as HTMLFormElement);
  // handleSubmit асинхронный: дожидаемся вызова onSubmit.
  await waitFor(() => expect(submitted).toEqual([{ config: '{"a": 5}' }]));
});
