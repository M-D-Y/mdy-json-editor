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

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createEditor, type EditorModel } from '@mdy-json-editor/core';
import { JsonField, type JsonFieldProps } from './JsonField.js';
import { useEditor } from './useEditor.js';

/** Пропсы поля, которые диалог передаёт вниз как есть. */
export type JsonFieldDialogFieldProps = Omit<JsonFieldProps, 'editor' | 'value' | 'onChange' | 'onBlur' | 'id' | 'className'>;

export interface JsonFieldDialogProps extends JsonFieldDialogFieldProps {
  open: boolean;
  /** Текст документа при открытии окна. */
  value: string;
  /** Передаётся по Apply (окно остаётся открытым) и по OK (окно закрывается). */
  onChange?: (text: string) => void;
  /** Закрытие окна: Cancel, Escape, щелчок по затемнению, OK. */
  onClose: () => void;
  title?: ReactNode;
  /** Ширина окна; по умолчанию min(1200px, 94vw). */
  width?: string;
  /** Высота окна; по умолчанию 88vh. */
  height?: string;
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Модальное окно поля (§8): то же поле на весь экран.
 * При открытии создаётся своя модель; правки уходят наружу только по Apply или OK.
 * В режиме readOnly — единственная кнопка Close.
 */
export function JsonFieldDialog({
  open,
  value,
  onChange,
  onClose,
  title,
  width = 'min(1200px, 94vw)',
  height = '88vh',
  readOnly = false,
  autoDark = false,
  ...fieldProps
}: JsonFieldDialogProps): ReactNode {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [editor, setEditor] = useState<EditorModel | null>(null);
  const [dirty, setDirty] = useState(false);
  /** Текст на момент открытия или последнего Apply/OK. */
  const saved = useRef(value);
  const opener = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Подписка на модель окна: кнопки Apply/OK и подпись зависят от её состояния.
  const { version } = useEditor(editor ?? EMPTY_EDITOR);
  void version;

  // Каждое открытие — своя модель из текущего значения: правки не трогают внешний текст до Apply/OK.
  useEffect(() => {
    if (!open) return;
    setEditor(createEditor({ text: value, format: fieldProps.format ?? 'auto', yamlParser: fieldProps.yamlParser, defaultDepth: fieldProps.defaultDepth }));
    saved.current = value;
    setDirty(false);
    opener.current = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
    // Значение и настройки фиксируются на момент открытия.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Подпись «Unsaved changes»: сравнивается с последним сохранённым текстом.
  useEffect(() => {
    if (!editor) return;
    const sync = () => setDirty(editor.text !== saved.current);
    sync();
    return editor.subscribe(sync);
  }, [editor]);

  // Закрытие возвращает фокус на открывший элемент.
  useEffect(() => {
    if (open) return;
    const element = opener.current;
    opener.current = null;
    if (element && typeof element.focus === 'function' && element.isConnected) element.focus();
  }, [open]);

  // Фокус при открытии уходит в таблицу.
  useEffect(() => {
    if (!open || !editor) return;
    const timer = setTimeout(() => {
      const tree = dialogRef.current?.querySelector<HTMLElement>('[role="treegrid"]');
      (tree ?? dialogRef.current)?.focus();
    }, 0);
    return () => clearTimeout(timer);
  }, [open, editor]);

  const close = useCallback(() => {
    onCloseRef.current();
  }, []);

  // Escape закрывает окно; Tab не уходит за его пределы.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== 'Tab') return;
      const root = dialogRef.current;
      if (!root) return;
      const items = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(el => el.offsetParent !== null || el === document.activeElement);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (event.shiftKey && (active === first || !root.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [open, close]);

  if (!open || !editor) return null;

  const valid = editor.valid;
  const blocked = !readOnly && !valid;
  const apply = () => {
    if (!valid) return;
    saved.current = editor.text;
    onChange?.(editor.text);
    setDirty(false);
  };
  const ok = () => {
    if (!valid) return;
    saved.current = editor.text;
    onChange?.(editor.text);
    setDirty(false);
    close();
  };

  return (
    <div
      className="jte-dialog-backdrop"
      onMouseDown={event => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        className={`jte-dialog${autoDark ? ' jte-auto-dark' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        ref={dialogRef}
        tabIndex={-1}
        style={{ width, height }}
      >
        <header className="jte-dialog-head">
          <h2 className="jte-dialog-title" id={titleId}>
            {title ?? 'Edit'}
          </h2>
          <span className="jte-kind">{dirty ? 'Unsaved changes' : 'No changes'}</span>
        </header>
        <div className="jte-dialog-body">
          <JsonField
            editor={editor}
            {...fieldProps}
            readOnly={readOnly}
            maxHeight="none"
            className="jte-dialog-field"
            onError={fieldProps.onError}
          />
        </div>
        <footer className="jte-dialog-foot">
          {blocked && (
            <span className="jte-dialog-note" role="status">
              Fix the syntax errors to save.
            </span>
          )}
          {readOnly ? (
            <button type="button" className="jte-tool jte-dialog-primary" onClick={close}>
              Close
            </button>
          ) : (
            <>
              <button type="button" className="jte-tool" onClick={close}>
                Cancel
              </button>
              <button type="button" className="jte-tool" onClick={apply} disabled={blocked} title={blocked ? 'Fix the syntax errors to save' : 'Save and keep the dialog open'}>
                Apply
              </button>
              <button
                type="button"
                className="jte-tool jte-dialog-primary"
                onClick={ok}
                disabled={blocked}
                title={blocked ? 'Fix the syntax errors to save' : 'Save and close'}
              >
                OK
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}

/** Модель-заглушка для подписки, пока окно не открыто. */
const EMPTY_EDITOR = createEditor({ text: '' });
