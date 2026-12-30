// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

// Поле с JSON/YAML-содержимым и маленькой кнопкой «⋯» справа внутри поля.
// Кнопка открывает редактор:
//  - 'inline' — тот же EmbeddedJsonField прямо под полем (пример 1);
//  - 'dialog' — JsonFieldDialog на весь экран (пример 2).
import { forwardRef, useId, useImperativeHandle, useMemo, useState, type ReactNode, type RefObject } from 'react';
import type { EditorModel } from '@mdy-json-editor/core/editor/editor';
import { useT } from './i18n.js';
import { EmbeddedJsonField } from './EmbeddedJsonFieldRoot.js';
import type { EmbeddedJsonFieldProps } from './EmbeddedJsonField.js';
import { JsonFieldDialog } from './JsonFieldDialog.js';
import { AppIcon } from './icons.js';
import type { TextViewHandle } from './textView.js';

export type FieldTriggerMode = 'inline' | 'dialog';

export interface JsonFieldTriggerProps {
  /** Текст документа (управляемое поле). */
  value: string;
  onChange?: (text: string) => void;
  /** Label поля. */
  label?: ReactNode;
  /** Как открывать редактор: инлайново или модальным окном. */
  mode?: FieldTriggerMode;
  /** Подпись кнопки-многоточия (для скринридеров). */
  buttonLabel?: string;
  /** Заголовок модального окна / инлайновой формы. */
  title?: ReactNode;
  /** Только просмотр: редактирование недоступно. */
  readOnly?: boolean;
  disabled?: boolean;
  /** Пропсы EmbeddedJsonField для инлайнового вида. */
  fieldProps?: Partial<Omit<EmbeddedJsonFieldProps, 'value' | 'onChange'>>;
  /** Ширина/высота модального окна. */
  width?: string;
  height?: string;
  /** Своя модель (тогда value не обязателен). */
  editor?: EditorModel;
  /** Прокидывается в JsonFieldDialog. */
  textViewRef?: RefObject<TextViewHandle | null>;
  className?: string;
}

export interface JsonFieldTriggerHandle {
  /** Открыть редактор программно. */
  open(): void;
  /** Закрыть. */
  close(): void;
}

/**
 * Поле ввода с JSON/YAML-содержимым и кнопкой «⋯» справа внутри поля.
 * Кнопка открывает редактор — инлайновый (под полем) или в модальном окне.
 */
export const JsonFieldTrigger = forwardRef<JsonFieldTriggerHandle, JsonFieldTriggerProps>(function JsonFieldTrigger(
  {
    value,
    onChange,
    label,
    mode = 'dialog',
    buttonLabel,
    title,
    readOnly = false,
    disabled = false,
    fieldProps,
    width,
    height,
    editor,
    textViewRef,
    className,
  },
  ref,
) {
  const { t } = useT();
  const resolvedButtonLabel = buttonLabel ?? t('trigger.edit');
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  useImperativeHandle(ref, () => ({ open: () => setOpen(true), close: () => setOpen(false) }), []);

  // Сводка содержимого в поле: формат и число строк.
  const summary = useMemo(() => {
    const text = editor ? editor.text : value;
    if (text.trim() === '') return t('trigger.empty');
    const lines = text.split('\n').length;
    const format = /^\s*[[{]/.test(text) ? 'JSON' : 'YAML';
    return t('trigger.summary', { format, lines });
  }, [value, editor]);

  const field = (
    <EmbeddedJsonField
      {...fieldProps}
      editor={editor}
      value={editor ? undefined : value}
      onChange={editor ? undefined : onChange}
      format={fieldProps?.format ?? 'auto'}
      label={label}
      readOnly={readOnly}
      disabled={disabled}
    />
  );

  const toggle = () => (mode === 'inline' ? setOpen(v => !v) : setOpen(true));

  return (
    <div className={`jte-trigger jte-trigger-${mode}${className ? ` ${className}` : ''}`}>
      <div className={`jte-trigger-input${disabled ? ' jte-trigger-input-disabled' : ''}`}>
        <input
          className="jte-trigger-text"
          type="text"
          value={summary}
          readOnly
          disabled={disabled}
          aria-label={typeof label === 'string' ? t('trigger.labelSummary', { label }) : t('trigger.summaryLabel')}
          title={summary}
        />
        <button
          type="button"
          className="jte-trigger-dots"
          onClick={toggle}
          disabled={disabled}
          aria-label={resolvedButtonLabel}
          title={resolvedButtonLabel}
          aria-expanded={mode === 'inline' ? open : undefined}
          aria-haspopup={mode === 'dialog' ? 'dialog' : undefined}
          aria-controls={mode === 'inline' ? bodyId : undefined}
        >
          <AppIcon />
        </button>
      </div>
      {mode === 'inline' && open && (
        <div className="jte-trigger-body" id={bodyId}>
          {field}
        </div>
      )}
      {mode === 'dialog' && (
        <JsonFieldDialog
          open={open}
          value={value}
          onChange={onChange}
          onClose={() => setOpen(false)}
          title={title ?? label}
          readOnly={readOnly}
          width={width}
          height={height}
          textViewRef={textViewRef}
          {...fieldProps}
        />
      )}
    </div>
  );
});
