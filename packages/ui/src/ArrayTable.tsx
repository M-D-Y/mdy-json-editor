// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { useEffect, useMemo, useRef, useState } from 'react';
import type { DocNode } from '@mdy-json-editor/core/document/types';
import type { EditorModel } from '@mdy-json-editor/core/editor/editor';
import { CellEditor } from './CellEditor.js';
import { displayValue, previewOf } from './format.js';
import { NestedTree } from './NestedTree.js';
import { useT } from './i18n.js';

export type ArrayColumn = 'value' | 'type';

/** Доступ редактора дерева к таблице массива: поля и открытие правки ячейки. */
export interface ArrayTableHandle {
  fields: string[];
  startEdit: (field: string, column: ArrayColumn, typedChar?: string) => void;
}

export interface ArrayTableProps {
  editor: EditorModel;
  /** Узел-массив, элементы которого показаны строками. */
  owner: DocNode;
  /** Показано не более этого числа элементов. */
  limit: number;
  /** Идентификатор активного элемента и активное поле (null — колонка «#»). */
  activeId: string | null;
  activeField: string | null;
  readOnly: boolean;
  confirm: (message: string) => boolean;
  onError: (message: string) => void;
  onActivate: (itemId: string, field: string | null) => void;
  onLimitChange: (limit: number) => void;
  onController: (controller: ArrayTableHandle | null) => void;
  /** Развёрнутые вложенные значения (id узлов); состояние хранит TreeTable. */
  nestedExpanded: ReadonlySet<string>;
  onNestedToggle: (nodeId: string) => void;
}

const PAGE = 100;

interface Editing {
  nodeId: string;
  column: ArrayColumn;
  typedChar?: string;
  /** Группа истории: создание поля и выбор типа — один шаг. */
  group?: string;
}

/** Ключи объектов-элементов в порядке первого появления. */
export function arrayFields(owner: DocNode): string[] {
  const fields: string[] = [];
  for (const item of owner.children) {
    if (item.kind !== 'object') continue;
    for (const child of item.children) {
      if (child.key !== null && !fields.includes(child.key)) fields.push(child.key);
    }
  }
  return fields;
}

/** В массиве есть хотя бы один объект — таблица строится по ключам. */
export function hasObjectItems(owner: DocNode): boolean {
  return owner.children.some(item => item.kind === 'object');
}

/** Колонка для массива без объектов: единственная колонка значения. */
export const VALUE_COLUMN = 'value';

/**
 * Массив однотипных объектов в виде таблицы: строка — элемент, колонка — ключ.
 * Правки идут через ту же модель документа, что и дерево.
 */
export function ArrayTable({
  editor,
  owner,
  limit,
  activeId,
  activeField,
  readOnly,
  confirm,
  onError,
  onActivate,
  onLimitChange,
  onController,
  nestedExpanded,
  onNestedToggle,
}: ArrayTableProps) {
  const { t, e } = useT();
  const [editing, setEditing] = useState<Editing | null>(null);
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;

  const fields = useMemo(() => arrayFields(owner), [owner]);
  // Массив без объектов (скаляры или пустой) показывается одной колонкой значения.
  const scalarMode = fields.length === 0;
  const columns = scalarMode ? [VALUE_COLUMN] : fields;
  const items = owner.children.slice(0, limit);
  const gridStyle = { gridTemplateColumns: `56px repeat(${columns.length}, minmax(80px, 160px))` };
  const minWidth = 56 + 80 * columns.length;

  const startEdit = (field: string, column: ArrayColumn, typedChar?: string, itemId?: string) => {
    if (readOnly || editing) return;
    // itemId — только что созданный элемент, ещё не попавший в activeId.
    const item = editor.getNode(itemId ?? activeIdRef.current ?? '') ?? owner.children[owner.children.length - 1];
    if (!item || !canEditNode(editor, item)) {
      onError(editBlockReason(item, t));
      return;
    }
    // Массив скаляров: правится сам элемент, а не ребёнок по ключу.
    if (item.kind === 'value') {
      if (column === 'value' && item.valueType === 'null') {
        onError(t('tree.nullEdit'));
        column = 'type';
      }
      setEditing({ nodeId: item.id, column, typedChar });
      return;
    }
    if (item.kind !== 'object') {
      onError(editBlockReason(item, t));
      return;
    }
    let child = item.children.find(c => c.key === field);
    // Ключа нет у элемента: правка ячейки сначала создаёт поле.
    let group: string | undefined;
    if (!child) {
      group = `array-field:${item.id}:${field}:${Date.now()}`;
      const result = editor.insertChild(item.id, { key: field, value: { kind: 'value', valueType: 'null', value: null } }, {}, { group });
      if (!result.ok) {
        onError(e(result));
        return;
      }
      const created = editor.getNode(result.value.id);
      if (!created) return;
      child = created;
      column = 'type';
    }
    if (column === 'value' && child.valueType === 'null') {
      onError(t('tree.nullEdit'));
      column = 'type';
    }
    setEditing({ nodeId: child.id, column, typedChar, group: column === 'type' ? group : undefined });
  };

  useEffect(() => {
    onController({ fields, startEdit });
    return () => onController(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fields, owner, editor]);

  // Правимая ячейка исчезла из документа — редактор закрывается.
  const editingNode = editing ? editor.getNode(editing.nodeId) : undefined;
  useEffect(() => {
    if (editing && !editingNode) setEditing(null);
  }, [editing, editingNode]);

  const renderCell = (item: DocNode, field: string) => {
    // Скалярный элемент показывается в единственной колонке значения.
    const scalar = item.kind === 'value';
    const child = scalar ? item : item.kind === 'object' ? item.children.find(c => c.key === field) : undefined;
    const isActive = activeId === item.id && activeField === field;
    const open = editing && child && editing.nodeId === child.id ? editing : null;
    const inEdit = open !== null;
    let content;
    if (open && editingNode) {
      content = (
        <CellEditor
          editor={editor}
          node={editingNode}
          column={open.column}
          historyGroup={open.group}
          typedChar={open.typedChar}
          onCancel={() => setEditing(null)}
          onRenamed={() => undefined}
          onError={onError}
          confirm={confirm}
        />
      );
    } else if (!child) {
      content = <span className="jte-array-missing" />;
    } else if (child.kind === 'value') {
      // Те же цвета типов, что в дереве: string зелёным, number/integer оранжевым.
      content = (
        <span className={`jte-value jte-value-${child.valueType}${child.value === null ? ' jte-value-null' : ''}`}>
          {displayValue(child.value)}
        </span>
      );
    } else {
      content = (
        <>
          <span className="jte-value jte-value-preview">{previewOf(child)}</span>
          <button
            type="button"
            className="jte-tool jte-nested-btn"
            aria-label={nestedExpanded.has(child.id) ? t('tree.collapseNested') : t('tree.expandNested')}
            aria-expanded={nestedExpanded.has(child.id)}
            tabIndex={-1}
            onMouseDown={event => event.stopPropagation()}
            onClick={event => {
              event.stopPropagation();
              onNestedToggle(child.id);
            }}
          >
            {nestedExpanded.has(child.id) ? '▾' : '▸'}
          </button>
        </>
      );
    }
    const editable = !readOnly && child?.kind === 'value';
    return (
      <div
        key={field}
        role="gridcell"
        aria-selected={isActive}
        className={`jte-array-cell${isActive ? ' jte-cell-active' : ''}${editable ? ' jte-array-cell-editable' : ''}${
          !child ? ' jte-array-cell-missing' : ''
        }`}
        title={
          child
            ? child.kind === 'value'
              ? `${field}: ${child.valueType}`
              : t('tree.nestedCellHint', { field })
            : t('tree.missingCellHint', { field })
        }
        onMouseDown={() => onActivate(item.id, field)}
        onDoubleClick={() => {
          if (!child) return;
          if (child.kind === 'value') startEdit(field, child.valueType === 'null' ? 'type' : 'value');
          else if (child.children.length > 0) onNestedToggle(child.id);
        }}
      >
        {content}
      </div>
    );
  };

  return (
    <div
      className="jte-array"
      role="table"
      aria-label={t('tree.arrayAsTable', { key: owner.key ?? t('type.array') })}
      // Отступ уровня вложенности: слева остаются целыми линии-направляющие родителей,
      // подтаблица не «разрезает» дерево и не растягивается на всю ширину.
      style={{ marginLeft: owner.depth * 16 }}
    >
      <div className="jte-array-inner" style={{ minWidth }}>
        <div role="row" className="jte-array-row jte-array-head" style={gridStyle}>
          <div className="jte-array-index">#</div>
          {columns.map(field => (
            <div key={field} role="columnheader" className="jte-array-cell" title={field}>
              {field}
            </div>
          ))}
        </div>
        {items.length === 0 && (
          <div className="jte-array-empty" role="row">
            {t('tree.noItems')}
          </div>
        )}
        {items.map((item, index) => (
          <div
            key={item.id}
            role="row"
            aria-selected={activeId === item.id}
            className={`jte-array-row jte-array-item${activeId === item.id ? ' jte-row-active' : ''}${item.readonly ? ' jte-row-readonly' : ''}`}
            style={gridStyle}
          >
            <div
              className={`jte-array-index${activeId === item.id && activeField === null ? ' jte-cell-active' : ''}`}
              title={item.kind === 'value' ? displayValue(item.value) : undefined}
              onMouseDown={() => onActivate(item.id, null)}
            >
              {index}
            </div>
            {columns.map(field => renderCell(item, field))}
            {item.kind === 'object' &&
              item.children
                .filter(c => c.kind !== 'value' && nestedExpanded.has(c.id))
                .map(child => (
                  <div key={child.id} className="jte-nested-wrap">
                    <NestedTree editor={editor} root={child} readOnly={readOnly} confirm={confirm} onError={onError} />
                  </div>
                ))}
          </div>
        ))}
        <div className="jte-array-foot">
          <button type="button" className="jte-tool" disabled={readOnly || !editor.valid} onClick={() => addBlank()} title={t('tree.addItem')}>
            {t('tree.addItemShort')}
          </button>
          {owner.children.length > limit && (
            <button type="button" className="jte-tool" onClick={() => onLimitChange(limit + PAGE)}>
              {t('tree.showMore', { count: Math.min(PAGE, owner.children.length - limit) })}
            </button>
          )}
          {owner.children.length > limit && (
            <span className="jte-kind">
              {t('tree.shownOf', { shown: limit, total: owner.children.length })}
            </span>
          )}
        </div>
      </div>
    </div>
  );

  /** Новый элемент — объект с единственным полем, которое сразу получает имя. */
  function addBlank() {
    if (readOnly) return;
    // Массив без объектов: добавляется скаляр (null), затем сразу выбирается тип.
    if (fields.length === 0) {
      const result = editor.insertChild(owner.id, { value: { kind: 'value', valueType: 'null', value: null } });
      if (!result.ok) {
        onError(e(result));
        return;
      }
      onActivate(result.value.id, VALUE_COLUMN);
      startEdit(VALUE_COLUMN, 'type', undefined, result.value.id);
      return;
    }
    const keys = new Set(owner.children.flatMap(c => c.children.map(k => k.key)));
    let key = 'field';
    for (let n = 2; keys.has(key); n++) key = `field${n}`;
    // Элемент и его первое поле — один шаг истории.
    const group = `array-add:${Date.now()}`;
    const result = editor.insertChild(owner.id, { value: { kind: 'object' } }, {}, { group });
    if (!result.ok) {
      onError(e(result));
      return;
    }
    const field = editor.insertChild(result.value.id, { key, value: { kind: 'value', valueType: 'null', value: null } }, {}, { group });
    if (field.ok) onActivate(result.value.id, key);
    else onError(e(field));
  }
}

const canEditNode = (editor: EditorModel, node: DocNode | undefined): boolean => Boolean(node && node.parent && !node.readonly && editor.valid);
const editBlockReason = (node: DocNode | undefined, t: (key: any) => string): string => (!node ? t('tree.itemNotFound') : node.parent ? t('tree.nodeReadOnly') : t('tree.rootCannotEdit'));
