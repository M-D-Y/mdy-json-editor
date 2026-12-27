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

import { useEffect, useRef, useState } from 'react';
import { scalarToken } from '@mdy-json-editor/core';
import type { DocNode, EditorModel, ScalarType, SchemaPropertyInfo, ValueType } from '@mdy-json-editor/core';
import { applyEdit, parseScalar, valueForType } from './editing.js';
import { VALUE_TYPES } from './format.js';
import type { ColumnId } from './TreeTable.js';

export interface CellEditorProps {
  editor: EditorModel;
  node: DocNode;
  column: ColumnId;
  /** Сведения о свойстве схемы: нужны колонкам format / enum / default. */
  schemaInfo?: SchemaPropertyInfo | null;
  /** Группа истории: шаги с одной группой сливаются в один (создание поля + выбор типа). */
  historyGroup?: string;
  /** Символ, с которого начали правку. */
  typedChar?: string;
  /** Закончить правку без записи. */
  onCancel: () => void;
  /** Переименование меняет идентификатор узла: таблица переносит выделение. */
  onRenamed: (newId: string) => void;
  onError: (message: string) => void;
  confirm: (message: string) => boolean;
}

type SchemaColumn = 'format' | 'enum' | 'default';

const isSchemaColumn = (column: ColumnId): column is SchemaColumn =>
  column === 'format' || column === 'enum' || column === 'default';

/** Начальный текст редактора ячейки свойства схемы. */
function schemaInitial(column: SchemaColumn, info: SchemaPropertyInfo | null | undefined): string {
  if (!info) return '';
  if (column === 'format') return info.format ?? '';
  if (column === 'enum') return info.enumItems.map(scalarToken).join(', ');
  return info.hasDefault ? scalarToken(info.default) : '';
}

/**
 * Редактор ячейки: текст для ключа и значения, флажок для boolean, список для типа,
 * текст для format/enum и значение по типу свойства для default.
 * Запись в модель — одно действие истории; Escape отменяет.
 */
export function CellEditor({
  editor,
  node,
  column,
  schemaInfo,
  historyGroup,
  typedChar,
  onCancel,
  onRenamed,
  onError,
  confirm,
}: CellEditorProps) {
  const schemaColumn = isSchemaColumn(column) ? column : null;
  const isKey = column === 'key';
  const isType = column === 'type';
  const initialText = schemaColumn
    ? schemaInitial(schemaColumn, schemaInfo)
    : isKey
      ? (node.key ?? '')
      : node.value === null
        ? ''
        : String(node.value ?? '');
  const isBooleanValue = !isKey && !isType && !schemaColumn && node.valueType === 'boolean';
  const isBooleanDefault = schemaColumn === 'default' && schemaInfo?.defaultType === 'boolean';
  const isCheckbox = isBooleanValue || isBooleanDefault;
  const [text, setText] = useState(typedChar ?? initialText);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const cancelled = useRef(false);

  // Фокус приходит в редактор при открытии, курсор — в конец текста.
  useEffect(() => {
    const input = inputRef.current;
    if (input instanceof HTMLInputElement && input.type === 'text') input.setSelectionRange(text.length, text.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const commit = (): boolean => {
    if (isType) return true;
    if (isKey) {
      if (text.trim() === '') {
        setError('Key must not be empty');
        return false;
      }
      if (text === node.key) return true;
      const result = editor.setKey(node.id, text);
      if (!result.ok) {
        onError(result.error);
        return false;
      }
      onRenamed(result.value.id);
      return true;
    }
    if (schemaColumn) {
      if (text === initialText) return true;
      const defaultType = schemaInfo?.defaultType;
      if (schemaColumn === 'default' && (defaultType === 'integer' || defaultType === 'number')) {
        const parsed = parseScalar(text, defaultType as ScalarType);
        if (!parsed.ok) {
          setError(parsed.error);
          return false;
        }
      }
      const value = text.trim() === '' ? null : schemaColumn === 'default' ? text : text.trim();
      const result = editor.setPropertyField(node.id, schemaColumn, value);
      if (!result.ok) {
        onError(result.error);
        return false;
      }
      return true;
    }
    if (node.kind !== 'value') return true;
    const parsed = parseScalar(text, node.valueType as ScalarType);
    if (!parsed.ok) {
      setError(parsed.error);
      return false;
    }
    if (parsed.value === node.value) return true;
    return applyEdit(editor.setValue(node.id, { kind: 'value', valueType: node.valueType as ScalarType, value: parsed.value }), onError);
  };

  const close = () => {
    if (!cancelled.current && !commit()) return;
    cancelled.current = true;
    onCancel();
  };

  const changeType = (type: ValueType) => {
    if (type === node.valueType) {
      close();
      return;
    }
    const losesChildren = node.children.length > 0;
    if (losesChildren && !confirm(`Changing the type discards ${node.children.length} child item(s). Continue?`)) return;
    cancelled.current = true;
    const options = historyGroup ? { group: historyGroup } : {};
    if (applyEdit(editor.setValue(node.id, valueForType(node, type), options), onError)) onCancel();
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelled.current = true;
      onCancel();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (commit()) {
        cancelled.current = true;
        onCancel();
      }
    } else if (event.key === 'Tab') {
      // Выход из редактора: запись и обычный переход к следующей ячейке.
      close();
    }
  };

  if (isType) {
    return (
      <select
        className="jte-editor jte-type-select"
        aria-label="Value type"
        value={node.valueType}
        autoFocus
        onBlur={close}
        onKeyDown={onKeyDown}
        onChange={event => changeType(event.target.value as ValueType)}
      >
        {VALUE_TYPES.map(type => (
          <option key={type} value={type}>
            {type}
          </option>
        ))}
      </select>
    );
  }

  if (isCheckbox) {
    const checked = isBooleanDefault ? schemaInfo?.default === true : node.value === true;
    return (
      <label className="jte-editor jte-check">
        <input
          ref={inputRef}
          type="checkbox"
          aria-label="Value"
          autoFocus
          checked={checked}
          onBlur={close}
          onKeyDown={onKeyDown}
          onChange={event => {
            cancelled.current = true;
            if (isBooleanDefault) applyEdit(editor.setPropertyField(node.id, 'default', String(event.target.checked)), onError);
            else applyEdit(editor.setValue(node.id, { kind: 'value', valueType: 'boolean', value: event.target.checked }), onError);
          }}
        />
        {checked ? 'true' : 'false'}
      </label>
    );
  }

  const label = isKey ? 'Key' : schemaColumn === 'format' ? 'Format' : schemaColumn === 'enum' ? 'Enum' : 'Value';
  return (
    <span className="jte-editor-wrap">
      <input
        ref={inputRef}
        className={`jte-editor jte-input${error ? ' jte-input-error' : ''}`}
        aria-label={label}
        aria-invalid={error ? true : undefined}
        autoFocus
        value={text}
        title={error ?? undefined}
        onBlur={close}
        onKeyDown={onKeyDown}
        onChange={event => {
          setText(event.target.value);
          setError(null);
        }}
      />
    </span>
  );
}
