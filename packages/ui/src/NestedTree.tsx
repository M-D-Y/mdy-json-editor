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

import { useEffect, useMemo, useState } from 'react';
import type { DocNode, EditorModel } from '@mdy-json-editor/core';
import { CellEditor } from './CellEditor.js';
import { applyEdit, uniqueKey } from './editing.js';
import { displayKey, displayType, displayValue, previewOf } from './format.js';
import { useEditor } from './useEditor.js';

type Column = 'key' | 'type' | 'value';
const COLUMNS: readonly Column[] = ['key', 'type', 'value'];
const GRID = '24px minmax(120px, 1fr) 84px minmax(140px, 2fr)';

export interface NestedTreeProps {
  editor: EditorModel;
  /** Значение ячейки таблицы массива: его потомки показываются деревом. */
  root: DocNode;
  readOnly: boolean;
  confirm: (message: string) => boolean;
  onError: (message: string) => void;
}

const canEditNode = (editor: EditorModel, node: DocNode | undefined): boolean =>
  Boolean(node && node.parent && !node.readonly && editor.valid);

/**
 * Вложенное дерево значения (key | type | value) под строкой таблицы массива.
 * Правки идут через ту же модель документа; состояние разворота — общее с моделью (isExpanded).
 */
export function NestedTree({ editor, root, readOnly, confirm, onError }: NestedTreeProps) {
  const { version } = useEditor(editor);
  const [active, setActive] = useState<{ rowId: string; column: Column } | null>(null);
  const [editing, setEditing] = useState<{ rowId: string; column: Column; typedChar?: string } | null>(null);

  // Видимые узлы поддерева: дети root с учётом раскрытия.
  const rows = useMemo(() => {
    void version;
    const out: DocNode[] = [];
    const walk = (node: DocNode): void => {
      for (const child of node.children) {
        out.push(child);
        if (child.children.length > 0 && editor.isExpanded(child.id)) walk(child);
      }
    };
    walk(root);
    return out;
  }, [root, version, editor]);

  // Активная или редактируемая строка исчезла — сбрасываем.
  useEffect(() => {
    if (active && !rows.some(r => r.id === active.rowId)) setActive(null);
    if (editing && !rows.some(r => r.id === editing.rowId)) setEditing(null);
  }, [rows, active, editing]);

  const report = onError;
  const editable = !readOnly && editor.valid;

  const startEdit = (node: DocNode, column: Column, typedChar?: string) => {
    if (!editable || editing) return;
    if (!canEditNode(editor, node)) {
      report(node.parent ? 'This node is read-only' : 'The root node cannot be edited here');
      return;
    }
    if (column === 'key' && node.key === null) {
      report('Array items do not have keys');
      return;
    }
    if (column === 'value' && node.kind !== 'value') {
      editor.toggle(node.id);
      return;
    }
    if (column === 'value' && node.valueType === 'null') {
      report('null has nothing to edit: choose another value type');
      return;
    }
    setEditing({ rowId: node.id, column, typedChar });
  };

  const add = () => {
    if (!editable || !active) return;
    const node = rows.find(r => r.id === active.rowId);
    if (!node) return;
    const target = node.kind === 'value' ? node.parent : node;
    if (!target) return;
    const isSibling = node.kind === 'value';
    const isMap = target.kind !== 'array';
    const key = isMap ? uniqueKey(target, 'field') : undefined;
    const next = isSibling ? target.children[(node.index ?? -1) + 1] : undefined;
    const result = editor.insertChild(
      target.id,
      { key, value: { kind: 'value', valueType: 'null', value: null } },
      next ? { beforeId: next.id } : {},
    );
    if (!result.ok) {
      report(result.error);
      return;
    }
    setActive({ rowId: result.value.id, column: isMap ? 'key' : 'value' });
    if (isMap) setEditing({ rowId: result.value.id, column: 'key' });
  };

  const remove = () => {
    if (!editable || !active) return;
    const node = rows.find(r => r.id === active.rowId);
    if (!node) return;
    if (!canEditNode(editor, node)) return report('This node is read-only');
    if (node.children.length > 0 && !confirm(`Delete "${displayKey(node)}" with ${node.children.length} item(s) inside?`)) return;
    const siblings = node.parent?.children ?? [];
    const neighbour = siblings[(node.index ?? 0) + 1]?.id ?? siblings[(node.index ?? 0) - 1]?.id;
    if (applyEdit(editor.remove(node.id), report)) {
      setActive(neighbour && rows.some(r => r.id === neighbour) ? { rowId: neighbour, column: active.column } : null);
    }
  };

  const shift = (direction: 'up' | 'down') => {
    if (!editable || !active) return;
    const node = rows.find(r => r.id === active.rowId);
    if (!node) return;
    if (!canEditNode(editor, node)) return report('This node is read-only');
    const result = editor.move(node.id, direction);
    if (result.ok) setActive({ rowId: result.value.id, column: active.column });
    else report(result.error);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    // Клавиатура вложенного дерева не должна всплывать в основную таблицу.
    event.stopPropagation();
    if ((event.target as HTMLElement).closest('.jte-editor')) return;
    const node = active ? rows.find(r => r.id === active.rowId) : undefined;
    if (!node || !active) {
      if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && rows.length > 0) {
        event.preventDefault();
        setActive({ rowId: rows[0].id, column: 'key' });
      }
      return;
    }
    const index = rows.indexOf(node);
    const mod = event.ctrlKey || event.metaKey;
    if (mod && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (!readOnly) {
        if (event.shiftKey) editor.redo();
        else editor.undo();
      }
      return;
    }
    if (mod && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      if (!readOnly) editor.redo();
      return;
    }
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      shift(event.key === 'ArrowUp' ? 'up' : 'down');
      return;
    }
    if (event.key === 'Delete' || event.key === 'Insert') {
      event.preventDefault();
      if (event.key === 'Delete') remove();
      else add();
      return;
    }
    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault();
        const next = rows[index + 1];
        if (next) setActive({ rowId: next.id, column: active.column });
        return;
      }
      case 'ArrowUp': {
        event.preventDefault();
        const prev = rows[index - 1];
        if (prev) setActive({ rowId: prev.id, column: active.column });
        return;
      }
      case 'ArrowLeft': {
        event.preventDefault();
        if (node.children.length > 0 && editor.isExpanded(node.id)) editor.collapse(node.id);
        else if (node.parent && node.parent.id !== root.id) setActive({ rowId: node.parent.id, column: active.column });
        return;
      }
      case 'ArrowRight': {
        event.preventDefault();
        if (node.children.length === 0) return;
        if (!editor.isExpanded(node.id)) {
          editor.expand(node.id);
          return;
        }
        const next = rows[index + 1];
        if (next && next.parent === node) setActive({ rowId: next.id, column: active.column });
        return;
      }
      case 'Tab': {
        event.preventDefault();
        const delta = event.shiftKey ? -1 : 1;
        const pos = COLUMNS.indexOf(active.column) + delta;
        if (pos >= 0 && pos < COLUMNS.length) setActive({ rowId: node.id, column: COLUMNS[pos] });
        else {
          const other = rows[index + (event.shiftKey ? -1 : 1)];
          if (other) setActive({ rowId: other.id, column: COLUMNS[event.shiftKey ? COLUMNS.length - 1 : 0] });
        }
        return;
      }
      case 'Enter':
      case 'F2': {
        event.preventDefault();
        startEdit(node, active.column);
        return;
      }
      default: {
        if (event.key.length === 1 && !mod && !event.altKey && !event.metaKey) {
          event.preventDefault();
          startEdit(node, active.column, event.key);
        }
      }
    }
  };

  const renderCell = (node: DocNode, column: Column) => {
    const isActive = active?.rowId === node.id && active.column === column;
    const inEdit = editing?.rowId === node.id && editing.column === column;
    const classes = `jte-cell jte-cell-${column} jte-nested-cell${isActive ? ' jte-cell-active' : ''}`;
    const inline = inEdit ? (
      <CellEditor
        editor={editor}
        node={node}
        column={column}
        typedChar={editing?.typedChar}
        onCancel={() => setEditing(null)}
        onRenamed={id => setActive({ rowId: id, column: 'key' })}
        onError={report}
        confirm={confirm}
      />
    ) : null;
    if (column === 'key') {
      return (
        <div className={classes} data-column="key" onDoubleClick={() => startEdit(node, 'key')}>
          {inline ?? (
            <>
              <span className="jte-indent" style={{ width: Math.max(0, node.depth - root.depth - 1) * 14 }} />
              <span className="jte-key-text" title={node.meta.commentBefore || node.meta.comment}>
                {displayKey(node)}
              </span>
              {node.readonly && <span className="jte-badge" title="Read-only">ro</span>}
            </>
          )}
        </div>
      );
    }
    if (column === 'type') {
      return (
        <div className={classes} data-column="type" onDoubleClick={() => startEdit(node, 'type')}>
          {inline ?? <span className={`jte-type jte-type-${node.valueType}`}>{displayType(node)}</span>}
        </div>
      );
    }
    const expanded = editor.isExpanded(node.id);
    const text = node.kind === 'value' ? displayValue(node.value) : expanded ? '' : previewOf(node);
    return (
      <div className={classes} data-column="value" onDoubleClick={() => startEdit(node, 'value')}>
        {inline ?? (
          <span className={`jte-value${node.kind !== 'value' && !expanded ? ' jte-value-preview' : ''}`}>{text}</span>
        )}
      </div>
    );
  };

  if (rows.length === 0) return null;

  return (
    <div className="jte-nested">
      <div
        className="jte-nested-tree"
        role="treegrid"
        aria-label={`${displayKey(root)} nested`}
        tabIndex={0}
        onKeyDown={onKeyDown}
      >
        {rows.map(node => {
          const isActive = active?.rowId === node.id;
          const expanded = editor.isExpanded(node.id);
          return (
            <div
              key={node.id}
              role="row"
              aria-selected={isActive}
              className={`jte-row jte-nested-row${isActive ? ' jte-row-active' : ''}${node.readonly ? ' jte-row-readonly' : ''}`}
              style={{ display: 'grid', gridTemplateColumns: GRID, height: 26 }}
              onMouseDown={event => {
                if (event.button !== 0) return;
                const target = (event.target as HTMLElement).closest<HTMLElement>('[data-column]');
                const column = target?.dataset.column as Column | undefined;
                setActive({ rowId: node.id, column: column && COLUMNS.includes(column) ? column : active?.rowId === node.id ? active.column : 'key' });
              }}
            >
              <div className="jte-cell jte-cell-expand jte-nested-cell" data-column="expand" onMouseDown={event => event.stopPropagation()}>
                {node.children.length > 0 && (
                  <button
                    type="button"
                    className="jte-toggle"
                    aria-label={expanded ? 'Collapse' : 'Expand'}
                    tabIndex={-1}
                    onClick={event => {
                      event.stopPropagation();
                      editor.toggle(node.id);
                    }}
                  >
                    {expanded ? '▾' : '▸'}
                  </button>
                )}
              </div>
              {COLUMNS.map(column => (
                <div key={column} role="gridcell" className="jte-gridcell" style={{ display: 'contents' }}>
                  {renderCell(node, column)}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
