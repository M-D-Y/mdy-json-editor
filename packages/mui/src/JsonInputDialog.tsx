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

import { useId, useState, type ReactNode } from 'react';
import Button from '@mui/material/Button';
import { JsonFieldDialog, type JsonFieldDialogProps } from '@mdy-json-editor/ui';
import { useJteThemeVars } from './themeVars.js';

export interface JsonInputDialogProps extends Omit<JsonFieldDialogProps, 'open' | 'onClose' | 'title' | 'width' | 'height'> {
  /** Заголовок окна. */
  title?: ReactNode;
  /** Кнопка, открывающая окно; по умолчанию «Edit». */
  buttonLabel?: ReactNode;
  /** Кнопка в режиме просмотра. */
  viewButtonLabel?: ReactNode;
  size?: 'small' | 'medium' | 'large';
  variant?: 'text' | 'outlined' | 'contained';
  disabled?: boolean;
  className?: string;
}

/**
 * Кнопка, открывающая JsonFieldDialog в теме приложения.
 * В режиме readOnly окно показывает только Close (поведение JsonFieldDialog).
 */
export function JsonInputDialog({
  title,
  buttonLabel = 'Edit',
  viewButtonLabel = 'View',
  size = 'small',
  variant = 'outlined',
  disabled = false,
  className,
  readOnly = false,
  ...dialogProps
}: JsonInputDialogProps): ReactNode {
  const vars = useJteThemeVars();
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={className} style={vars} data-jte-mui="input-dialog">
      <Button
        size={size}
        variant={variant}
        disabled={disabled}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-controls={`${id}-dialog`}
      >
        {readOnly ? viewButtonLabel : buttonLabel}
      </Button>
      <JsonFieldDialog
        {...dialogProps}
        open={open}
        onClose={() => setOpen(false)}
        title={title ?? (readOnly ? 'View' : 'Edit')}
        readOnly={readOnly}
      />
    </div>
  );
}
