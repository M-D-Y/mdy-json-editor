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

import { useId, useMemo, useState, type ReactNode } from 'react';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import FormHelperText from '@mui/material/FormHelperText';
import InputLabel from '@mui/material/InputLabel';
import OutlinedInput from '@mui/material/OutlinedInput';
import { JsonField, JsonFieldDialog, type JsonFieldProps } from '@mdy-json-editor/ui';
import { useJteThemeVars } from './themeVars.js';

/** Пропсы поля, которые JsonTextField передаёт в JsonField как есть. */
export type JsonTextFieldFieldProps = Omit<
  JsonFieldProps,
  'editor' | 'value' | 'onChange' | 'onBlur' | 'label' | 'error' | 'helperText' | 'disabled' | 'readOnly' | 'required' | 'id' | 'className'
>;

export interface JsonTextFieldProps extends JsonTextFieldFieldProps {
  /** Текст документа (управляемое поле). */
  value?: string;
  onChange?: (text: string) => void;
  onBlur?: () => void;
  label?: ReactNode;
  /** Текст ошибки; `true` — ошибка без текста. */
  error?: boolean | ReactNode;
  helperText?: ReactNode;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  /** Размер как у TextField MUI. */
  size?: 'small' | 'medium';
  /** Ширина на всю строку. */
  fullWidth?: boolean;
  /** Заголовок диалога; по умолчанию — label. */
  dialogTitle?: ReactNode;
  /** Своя модель вместо value (неуправляемый режим). */
  editor?: JsonFieldProps['editor'];
  className?: string;
  id?: string;
}

/** Короткая сводка документа для поля: формат, тип и число строк. */
function summaryOf(text: string): string {
  if (text.trim() === '') return 'Empty';
  const lines = text.split('\n').length;
  const format = /^\s*[[{]/.test(text) ? 'JSON' : 'YAML';
  return `${format} · ${lines} line${lines === 1 ? '' : 's'}`;
}

/**
 * Поле JSON/YAML в оформлении TextField MUI (§4.3): контур с label, helperText и ошибкой.
 * Кнопка раскрытия открывает JsonInputDialog — то же поле на весь экран в теме приложения.
 * Работает с react-hook-form через Controller: value, onChange, onBlur.
 */
export function JsonTextField({
  value = '',
  onChange,
  onBlur,
  label,
  error = false,
  helperText,
  disabled = false,
  readOnly = false,
  required = false,
  size = 'medium',
  fullWidth = true,
  dialogTitle,
  editor,
  className,
  id,
  ...fieldProps
}: JsonTextFieldProps): ReactNode {
  const vars = useJteThemeVars();
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [open, setOpen] = useState(false);
  const showError = Boolean(error);
  const errorText = typeof error === 'boolean' ? undefined : (error || undefined);
  const summary = useMemo(() => summaryOf(value), [value]);

  return (
    <div className={className} style={vars} data-jte-mui="text-field">
      <FormControl variant="outlined" size={size} fullWidth={fullWidth} error={showError} disabled={disabled} required={required}>
        {label && <InputLabel htmlFor={inputId} shrink>{label}</InputLabel>}
        <OutlinedInput
          id={inputId}
          readOnly
          value={summary}
          inputProps={{ 'aria-label': typeof label === 'string' ? `${label} (read-only summary)` : 'Document summary' }}
          endAdornment={
            <Button
              size="small"
              variant="text"
              onClick={() => setOpen(true)}
              disabled={disabled}
              aria-label={readOnly ? 'View' : 'Edit'}
              title={readOnly ? 'Open the document for viewing' : 'Open the document in a dialog'}
              sx={{ whiteSpace: 'nowrap' }}
            >
              {readOnly ? 'View' : 'Edit'}
            </Button>
          }
          onBlur={onBlur}
        />
        {(showError || helperText) && (
          <FormHelperText>{showError ? (errorText ?? 'Invalid value') : helperText}</FormHelperText>
        )}
      </FormControl>
      {readOnly ? (
        <Dialog open={open} onClose={() => setOpen(false)} maxWidth="lg" fullWidth aria-labelledby={`${inputId}-title`}>
          <DialogTitle id={`${inputId}-title`}>{dialogTitle ?? label ?? 'View'}</DialogTitle>
          <DialogContent dividers style={vars}>
            <JsonField editor={editor} value={value} readOnly maxHeight="70vh" label={label} {...fieldProps} />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpen(false)}>Close</Button>
          </DialogActions>
        </Dialog>
      ) : (
        <JsonFieldDialog
          open={open}
          value={value}
          onChange={next => onChange?.(next)}
          onClose={() => setOpen(false)}
          title={dialogTitle ?? label ?? 'Edit'}
          readOnly={false}
          {...fieldProps}
        />
      )}
    </div>
  );
}
