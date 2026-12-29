// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { useId, useState, type ReactNode } from 'react';
import Button from '@mui/material/Button';
import { JsonFieldDialog, useT, type JsonFieldDialogProps } from '@mdy-json-editor/ui';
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
  const { t } = useT();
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
        {readOnly ? (viewButtonLabel ?? t('trigger.view')) : (buttonLabel ?? t('trigger.edit'))}
      </Button>
      <JsonFieldDialog
        {...dialogProps}
        open={open}
        onClose={() => setOpen(false)}
        title={title ?? (readOnly ? t('trigger.view') : t('trigger.edit'))}
        readOnly={readOnly}
      />
    </div>
  );
}
