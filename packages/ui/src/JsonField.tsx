// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createEditor, errorsToDiagnostics, type Diagnostic, type DocFormat, type EditorModel, type YamlParser } from '@mdy-json-editor/core';
import { Messages } from './Messages.js';
import { TreeTable, type ColumnId, type TreeTableHandle } from './TreeTable.js';
import { useEditor } from './useEditor.js';
import type { TextLocation, TextViewHandle } from './textView.js';

export interface JsonFieldProps {
  /** Готовая модель (неуправляемый режим). Без неё модель создаётся из value. */
  editor?: EditorModel;
  /** Текст документа в управляемом режиме. */
  value?: string;
  onChange?: (text: string, editor: EditorModel) => void;
  onBlur?: (editor: EditorModel) => void;
  format?: DocFormat | 'auto';
  yamlParser?: YamlParser;
  /** Внешняя схема для данных: строка JSON/YAML или объект (§7.7). */
  schema?: string | object;
  /** По умолчанию развёрнуты уровни меньше этой глубины. */
  defaultDepth?: number;
  columns?: readonly ColumnId[];
  label?: ReactNode;
  required?: boolean;
  /** Признак ошибки или её текст; поле показывается как ошибочное. */
  error?: boolean | ReactNode;
  helperText?: ReactNode;
  disabled?: boolean;
  /** Только просмотр: разворот доступен, правки и история — нет. */
  readOnly?: boolean;
  /** Следовать системной тёмной теме (по умолчанию тема светлая). */
  autoDark?: boolean;
  maxHeight?: number | string;
  /** Разрешить переключение в текстовый вид; сам вид передаётся в textRenderer. */
  allowTextToggle?: boolean;
  textRenderer?: (editor: EditorModel) => ReactNode;
  className?: string;
  id?: string;
  /** Вопрос перед удалением или сменой типа с потерей данных; по умолчанию window.confirm. */
  confirm?: (message: string) => boolean;
  /** Действие над документом не выполнено: текст ошибки модели. */
  onError?: (message: string) => void;
  /** Handle текстового вида: переход к позиции при выборе сообщения или строки таблицы. */
  textViewRef?: RefObject<TextViewHandle | null>;
  /** Запрос показать позицию в тексте, когда встроенного текстового вида нет (например, режим Split). */
  onShowText?: (target: TextLocation) => void;
  /** Изменился активный (выбранный) узел: id узла или null. */
  onActiveChange?: (nodeId: string | null) => void;
  /** Скрыть кнопки Undo/Redo во встроенной панели (если история уже есть в тулбаре приложения). */
  hideUndoRedo?: boolean;
  /** Скрыть кнопки Expand all / Collapse all во встроенной панели (если они уже есть в тулбаре приложения). */
  hideExpandCollapse?: boolean;
}

const KIND_LABEL: Record<string, string> = {
  empty: 'empty',
  data: 'JSON / YAML',
  'json-schema': 'JSON Schema',
  openapi: 'OpenAPI',
};

/**
 * Встраиваемое поле: таблица документа, сообщения и панель действий.
 * Знает только текст документа — ни файлов, ни окна, ни Electron.
 */
export function JsonField({
  editor: external,
  value,
  onChange,
  onBlur,
  format = 'auto',
  yamlParser,
  schema,
  defaultDepth,
  columns,
  label,
  required,
  error,
  helperText,
  disabled = false,
  readOnly = false,
  autoDark = false,
  maxHeight = 360,
  allowTextToggle = false,
  textRenderer,
  className,
  id,
  confirm,
  onError,
  textViewRef,
  onShowText,
  onActiveChange,
  hideUndoRedo = false,
  hideExpandCollapse = false,
}: JsonFieldProps): ReactNode {
  const controlled = external === undefined;
  const [created] = useState<EditorModel | null>(() =>
    external ?? createEditor({ text: value ?? '', format, yamlParser, defaultDepth, schema }),
  );
  // Режим (своя модель или переданная) не меняется между отрисовками, модель всегда есть.
  const editor = (external ?? created) as EditorModel;
  useEditor(editor);
  const [view, setView] = useState<'grid' | 'text'>('grid');
  const table = useRef<TreeTableHandle | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const locked = disabled || readOnly || !editor.valid;
  const fieldId = useId();

  // Управляемый режим: внешнее значение имеет приоритет.
  useEffect(() => {
    if (controlled && editor && editor.text !== (value ?? '')) editor.setText(value ?? '', { record: false });
    // value синхронизирует модель; editor стабилен.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, controlled, editor]);

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const lastReported = useRef(editor?.text);
  useEffect(() => {
    if (!editor) return;
    lastReported.current = editor.text;
    return editor.subscribe(() => {
      if (lastReported.current === editor.text) return;
      lastReported.current = editor.text;
      onChangeRef.current?.(editor.text, editor);
    });
  }, [editor]);

  if (!editor) return null;

  const kind = editor.documentKind;
  const showError = Boolean(error);
  const errorText = typeof error === 'boolean' || error === undefined || error === null ? undefined : (error || undefined);
  const textShown = view === 'text' && textRenderer !== undefined;
  const kindLabel = KIND_LABEL[kind.kind] ?? kind.kind;
  const canShowText = (allowTextToggle && textRenderer !== undefined) || onShowText !== undefined;

  /** Переход к позиции: встроенный текстовый вид, иначе — запрос наружу. */
  const showTextAt = (target: TextLocation) => {
    if (allowTextToggle && textRenderer) {
      setView('text');
      const handle = textViewRef?.current;
      if (handle) handle.reveal(target.offset, target.length);
      else setTimeout(() => textViewRef?.current?.reveal(target.offset, target.length), 0);
      return;
    }
    onShowText?.(target);
  };

  const toggleView = () => {
    const goingText = view !== 'text';
    setView(goingText ? 'text' : 'grid');
    if (goingText && activeId) {
      const node = editor.getNode(activeId);
      if (node) showTextAt({ offset: node.range.start, length: node.range.nodeEnd - node.range.start });
    }
  };

  return (
    <div
      className={`jte-field${showError ? ' jte-field-error' : ''}${disabled ? ' jte-field-disabled' : ''}${
        autoDark ? ' jte-auto-dark' : ''
      }${
        className ? ` ${className}` : ''
      }`}
      id={id ?? fieldId}
      aria-disabled={disabled || undefined}
      onBlur={() => onBlur?.(editor)}
    >
      {/* Тип документа показывается всегда: подсказка, что именно открыто. */}
      {(
        <div className="jte-field-head">
          {label && (
            <span className="jte-label">
              {label}
              {required && (
                <span className="jte-required" aria-hidden="true">
                  {' *'}
                </span>
              )}
            </span>
          )}
          <span className="jte-field-tools">
            <span className="jte-kind" title="Document type">
              {editor.format.toUpperCase()}
              {` · ${kindLabel}`}
              {kind.version ? ` ${kind.version}` : ''}
            </span>
            {allowTextToggle && textRenderer && (
              <button
                type="button"
                className="jte-tool"
                onClick={toggleView}
                disabled={disabled}
                title={textShown ? 'Show table' : 'Show text'}
              >
                {textShown ? 'Grid' : 'Text'}
              </button>
            )}
          </span>
        </div>
      )}

      {!textShown && (
        <div className="jte-toolbar" role="toolbar" aria-label="Table actions">
          {!hideExpandCollapse && (
            <>
              <button
                type="button"
                className="jte-tool"
                onClick={() => editor.expandAll()}
                disabled={disabled || editor.getRows().length === 0}
                title="Expand all"
              >
                Expand all
              </button>
              <button
                type="button"
                className="jte-tool"
                onClick={() => editor.collapseAll()}
                disabled={disabled || editor.getRows().length === 0}
                title="Collapse all"
              >
                Collapse all
              </button>
            </>
          )}
          {/* В режиме просмотра (§8) остаются только разворот и сворачивание. */}
          {!readOnly && (
            <>
              {!hideUndoRedo && (
                <>
                  <button
                    type="button"
                    className="jte-tool"
                    onClick={() => editor.undo()}
                    disabled={disabled || !editor.canUndo}
                    title="Undo (Ctrl+Z)"
                  >
                    Undo
                  </button>
                  <button
                    type="button"
                    className="jte-tool"
                    onClick={() => editor.redo()}
                    disabled={disabled || !editor.canRedo}
                    title="Redo (Ctrl+Y)"
                  >
                    Redo
                  </button>
                  <span className="jte-toolbar-sep" aria-hidden="true" />
                </>
              )}
              <button
                type="button"
                className="jte-tool"
                onClick={() => table.current?.add()}
                disabled={locked || activeId === null}
                title="Add a field or item (Insert)"
              >
                Add
              </button>
              <button
                type="button"
                className="jte-tool"
                onClick={() => table.current?.remove()}
                disabled={locked || activeId === null}
                title="Delete (Delete)"
              >
                Delete
              </button>
              <button
                type="button"
                className="jte-tool"
                onClick={() => table.current?.moveUp()}
                disabled={locked || activeId === null}
                title="Move up (Alt+↑)"
              >
                ↑
              </button>
              <button
                type="button"
                className="jte-tool"
                onClick={() => table.current?.moveDown()}
                disabled={locked || activeId === null}
                title="Move down (Alt+↓)"
              >
                ↓
              </button>
            </>
          )}
        </div>
      )}

      {editError && (
        <div className="jte-banner" role="alert">
          {editError}
          <button type="button" className="jte-tool" onClick={() => setEditError(null)} title="Dismiss the message">
            OK
          </button>
        </div>
      )}

      {!editor.valid && (
        <div className="jte-banner" role="alert">
          The document contains syntax errors. Editing is disabled until they are fixed.
        </div>
      )}

      {textShown ? (
        textRenderer(editor)
      ) : (
        <TreeTable
          ref={table}
          editor={editor}
          columns={columns}
          maxHeight={maxHeight}
          ariaLabel={typeof label === 'string' ? label : 'Document'}
          readOnly={disabled || readOnly}
          confirm={confirm}
          onError={message => {
            setEditError(message);
            onError?.(message);
          }}
          onActiveChange={id => {
            setActiveId(id);
            onActiveChange?.(id);
          }}
        />
      )}

      <Messages
        diagnostics={[...editor.diagnostics, ...editor.validationDiagnostics]}
        onSelect={canShowText ? item => showTextAt({ offset: item.offset, length: item.length }) : undefined}
      />

      {(showError || helperText) && (
        <div className={`jte-help${showError ? ' jte-help-error' : ''}`} role={showError ? 'alert' : undefined}>
          {showError && errorText ? errorText : null}
          {showError && !errorText ? 'Invalid value' : null}
          {!showError && helperText ? helperText : null}
        </div>
      )}
    </div>
  );
}
