// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// ─── Операции редактирования JSON Schema для Design View ─────────────────────
// Все изменения — точечные правки EditorModel (единая история Undo/Redo,
// сохраняются форматирование, порядок ключей и пользовательские ключевые слова).

import type { EditorModel, EditResult, HistoryOptions } from './editor.js';
import type { ScalarValue } from '../document/index.js';
import { isRequired } from './schema.js';
import {
  SCHEMA_TYPE_OPTIONS,
  schemaVersionUri,
  type SchemaAdditionalMode,
  type SchemaTypeChoice,
  type SchemaVersion,
} from './schemaKeywords.js';

const fail = <T>(error: string): EditResult<T> => ({ ok: false, error });

let groupSequence = 0;
function newGroup(prefix: string, id: string): string {
  groupSequence++;
  return `${prefix}:${id}:${Date.now()}:${groupSequence}`;
}

const STRING_KEYWORDS = new Set(['type', 'title', 'description', '$ref', '$id', 'id', 'format', 'pattern', '$schema']);
const NUMBER_KEYWORDS = new Set(['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf']);
const NON_NEGATIVE_INTEGER_KEYWORDS = new Set(['minLength', 'maxLength', 'minItems', 'maxItems', 'minProperties', 'maxProperties']);
const SCALAR_TYPES = new Set(['object', 'array', 'string', 'number', 'integer', 'boolean', 'null']);

/** Ключевые слова, которые умеет менять инспектор Design View. */
export const SCHEMA_EDITABLE_KEYWORDS: readonly string[] = [
  ...STRING_KEYWORDS,
  ...NUMBER_KEYWORDS,
  ...NON_NEGATIVE_INTEGER_KEYWORDS,
  'uniqueItems',
  'default',
  'enum',
  'examples',
  'const',
];

function isScalar(value: unknown): value is ScalarValue {
  return value === null || typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value));
}

/**
 * Ставит ключевое слово у узла-схемы. `undefined` — удалить ключ; пустые строки
 * и пустой enum тоже удаляют ключ (очистка поля не оставляет `""`/`null`).
 */
export function setSchemaKeyword(
  editor: EditorModel,
  nodeId: string,
  key: string,
  value: unknown,
  options: HistoryOptions = {},
): EditResult<{ id: string }> {
  if (!SCHEMA_EDITABLE_KEYWORDS.includes(key)) return fail(`Unsupported schema keyword "${key}"`);
  if (value === undefined) return editor.setKeyword(nodeId, key, null, options);

  if (STRING_KEYWORDS.has(key)) {
    if (typeof value !== 'string') return fail(`${key} must be a string`);
    if (key === 'type') {
      if (!SCALAR_TYPES.has(value)) return fail('Unknown schema type');
      return editor.setKeyword(nodeId, key, JSON.stringify(value), options);
    }
    if (value.trim() === '') return editor.setKeyword(nodeId, key, null, options);
    return editor.setKeyword(nodeId, key, JSON.stringify(value), options);
  }
  if (NUMBER_KEYWORDS.has(key)) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return fail(`${key} must be a number`);
    if (key === 'multipleOf' && value <= 0) return fail('multipleOf must be greater than zero');
    return editor.setKeyword(nodeId, key, JSON.stringify(value), options);
  }
  if (NON_NEGATIVE_INTEGER_KEYWORDS.has(key)) {
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) return fail(`${key} must be a non-negative integer`);
    return editor.setKeyword(nodeId, key, JSON.stringify(value), options);
  }
  if (key === 'uniqueItems') {
    if (typeof value !== 'boolean') return fail('uniqueItems must be a boolean');
    return value ? editor.setKeyword(nodeId, key, 'true', options) : editor.setKeyword(nodeId, key, null, options);
  }
  if (key === 'default') {
    if (!isScalar(value)) return fail('Default must be a scalar value');
    return editor.setKeyword(nodeId, key, JSON.stringify(value), options);
  }
  if (key === 'enum') {
    if (!Array.isArray(value) || !value.every(isScalar)) return fail('Enum must be a list of scalar values');
    if (value.length === 0) return editor.setKeyword(nodeId, key, null, options);
    return editor.setKeyword(nodeId, key, JSON.stringify(value), options);
  }
  if (key === 'examples') {
    if (!Array.isArray(value)) return fail('Examples must be an array');
    return editor.setKeyword(nodeId, key, JSON.stringify(value), options);
  }
  // const
  let serialized: string | undefined;
  try {
    serialized = JSON.stringify(value);
  } catch {
    serialized = undefined;
  }
  if (serialized === undefined) return fail('Const must be a JSON value');
  return editor.setKeyword(nodeId, key, serialized, options);
}

/** Меняет тип схемы; `any` удаляет ключ `type`. */
export function setSchemaType(
  editor: EditorModel,
  nodeId: string,
  type: SchemaTypeChoice,
  options: HistoryOptions = {},
): EditResult<{ id: string }> {
  if (!SCHEMA_TYPE_OPTIONS.some(option => option.value === type)) return fail('Unknown schema type');
  if (type === 'any') return editor.setKeyword(nodeId, 'type', null, options);
  return editor.setKeyword(nodeId, 'type', JSON.stringify(type), options);
}

/** Меняет версию стандарта — обновляет корневой `$schema`. */
export function setSchemaVersion(
  editor: EditorModel,
  version: SchemaVersion,
  options: HistoryOptions = {},
): EditResult<{ id: string }> {
  const root = editor.getRows()[0];
  if (!root) return fail('Document is empty');
  return editor.setKeyword(root.id, '$schema', JSON.stringify(schemaVersionUri(version)), options);
}

/** Меняет режим additionalProperties / additionalItems. */
export function setSchemaAdditional(
  editor: EditorModel,
  nodeId: string,
  keyword: 'additionalProperties' | 'additionalItems',
  mode: SchemaAdditionalMode,
  options: HistoryOptions = {},
): EditResult<{ id: string }> {
  const node = editor.getNode(nodeId);
  if (!node) return fail('Node not found');
  if (mode === 'allowed') return editor.setKeyword(nodeId, keyword, null, options);
  if (mode === 'forbidden') return editor.setKeyword(nodeId, keyword, 'false', options);
  const child = node.children.find(item => item.key === keyword);
  if (child && child.kind === 'object') return { ok: true, value: { id: child.id } };
  return editor.setKeyword(nodeId, keyword, '{}', options);
}

/**
 * Добавляет свойство в `properties` родительской схемы (создаёт `properties`,
 * если его нет). Новое свойство получает имя `propertyN` и `{"type":"string"}`.
 */
export function addSchemaProperty(
  editor: EditorModel,
  parentId: string,
  options: HistoryOptions & { name?: string } = {},
): EditResult<{ id: string; name: string; parentId: string }> {
  const parent = editor.getNode(parentId);
  if (!parent) return fail('Node not found');
  if (parent.kind !== 'object') return fail('Parent schema must be an object');
  const group = options.group ?? newGroup('schema-add-property', parentId);
  const history: HistoryOptions = { ...options, group };
  const props = parent.children.find(child => child.key === 'properties');
  const existingNames = new Set(
    props && props.kind === 'object' ? props.children.map(child => child.key).filter((key): key is string => key !== null) : [],
  );
  let name = options.name;
  if (name !== undefined) {
    if (name.trim() === '') return fail('Key must not be empty');
    if (existingNames.has(name)) return fail(`Key "${name}" already exists`);
  } else {
    let index = 1;
    do {
      name = `property${index++}`;
    } while (existingNames.has(name));
  }
  const propertyText = JSON.stringify({ type: 'string' });
  if (props && props.kind === 'object') {
    const created = editor.insertRawChild(props.id, name, propertyText, history);
    return created.ok ? { ok: true, value: { id: created.value.id, name, parentId } } : created;
  }
  const created = editor.setKeyword(parentId, 'properties', JSON.stringify({ [name]: { type: 'string' } }), history);
  if (!created.ok) return created;
  const property = editor.getNode(created.value.id)?.children.find(child => child.key === name);
  if (!property) return fail('The property could not be added');
  return { ok: true, value: { id: property.id, name, parentId } };
}

/** Создаёт `items` у массива, если его нет (схема по умолчанию — строка). */
export function addSchemaItems(
  editor: EditorModel,
  arrayId: string,
  options: HistoryOptions = {},
): EditResult<{ id: string; parentId: string }> {
  const node = editor.getNode(arrayId);
  if (!node) return fail('Node not found');
  if (node.kind !== 'object') return fail('Array schema must be an object');
  const items = node.children.find(child => child.key === 'items');
  if (items) {
    if (items.kind !== 'object') return fail('Items is already defined');
    return { ok: true, value: { id: items.id, parentId: arrayId } };
  }
  const created = editor.setKeyword(arrayId, 'items', JSON.stringify({ type: 'string' }), options);
  return created.ok ? { ok: true, value: { id: created.value.id, parentId: arrayId } } : created;
}

/** Удаляет свойство из `properties` и его имя из `required[]` (одна группа истории). */
export function removeSchemaProperty(editor: EditorModel, propId: string, options: HistoryOptions = {}): EditResult {
  const prop = editor.getNode(propId);
  if (!prop) return fail('Node not found');
  const props = prop.parent;
  if (!props || props.key !== 'properties' || props.parent === null) return fail('Not a schema property');
  const group = options.group ?? newGroup('schema-remove-property', propId);
  const history: HistoryOptions = { ...options, group };
  if (isRequired(prop)) {
    const unrequired = editor.setRequired(propId, false, history);
    if (!unrequired.ok) return unrequired;
  }
  const removed = editor.remove(propId, history);
  if (!removed.ok) return removed;
  const remaining = editor.getNode(props.id);
  if (remaining && remaining.children.length === 0) {
    const cleaned = editor.remove(props.id, history);
    if (!cleaned.ok) return cleaned;
  }
  return { ok: true, value: undefined };
}

/** Удаляет запись определения (`definitions`/`$defs`/`resourceDefinitions`). */
export function removeSchemaDefinition(editor: EditorModel, defId: string, options: HistoryOptions = {}): EditResult {
  const def = editor.getNode(defId);
  if (!def) return fail('Node not found');
  const map = def.parent;
  if (!map || !map.key || !['definitions', '$defs', 'resourceDefinitions'].includes(map.key)) {
    return fail('Not a schema definition');
  }
  const group = options.group ?? newGroup('schema-remove-definition', defId);
  const history: HistoryOptions = { ...options, group };
  const removed = editor.remove(defId, history);
  if (!removed.ok) return removed;
  const remaining = editor.getNode(map.id);
  if (remaining && remaining.children.length === 0) {
    const cleaned = editor.remove(map.id, history);
    if (!cleaned.ok) return cleaned;
  }
  return { ok: true, value: undefined };
}

/**
 * Переименовывает ключ свойства/определения; для свойства синхронно обновляет
 * его имя в `required[]` родителя. Возвращает новый id узла.
 */
export function renameSchemaKey(
  editor: EditorModel,
  nodeId: string,
  newKey: string,
  options: HistoryOptions = {},
): EditResult<{ id: string }> {
  const node = editor.getNode(nodeId);
  if (!node) return fail('Node not found');
  if (node.key === null) return fail('This node has no key');
  if (newKey.trim() === '') return fail('Key must not be empty');
  if (newKey === node.key) return { ok: true, value: { id: nodeId } };
  const isProperty = node.parent?.key === 'properties' && Boolean(node.parent?.parent);
  const required = isProperty && isRequired(node);
  const group = options.group ?? newGroup('schema-rename', nodeId);
  const history: HistoryOptions = { ...options, group };
  if (required) {
    const unrequired = editor.setRequired(nodeId, false, history);
    if (!unrequired.ok) return unrequired;
  }
  const renamed = editor.setKey(nodeId, newKey, history);
  if (!renamed.ok) return renamed;
  if (required) {
    const requiredAgain = editor.setRequired(renamed.value.id, true, history);
    if (!requiredAgain.ok) return requiredAgain;
  }
  return renamed;
}

/** Добавляет ветвь композиции (`allOf`/`anyOf`/`oneOf`) — пустую схему `{}`. */
export function addSchemaBranch(
  editor: EditorModel,
  nodeId: string,
  keyword: 'allOf' | 'anyOf' | 'oneOf',
  options: HistoryOptions = {},
): EditResult<{ id: string }> {
  const node = editor.getNode(nodeId);
  if (!node) return fail('Node not found');
  const group = options.group ?? newGroup('schema-add-branch', nodeId);
  const history: HistoryOptions = { ...options, group };
  const list = node.children.find(child => child.key === keyword);
  if (list && list.kind === 'array') {
    return editor.insertChild(list.id, { value: { kind: 'object' } }, {}, history);
  }
  const created = editor.setKeyword(nodeId, keyword, '[{}]', history);
  if (!created.ok) return created;
  const branch = editor.getNode(created.value.id)?.children[0];
  return branch ? { ok: true, value: { id: branch.id } } : fail('The branch could not be added');
}

/** Удаляет ветвь композиции по индексу; пустой массив ключевого слова удаляется. */
export function removeSchemaBranch(
  editor: EditorModel,
  nodeId: string,
  keyword: 'allOf' | 'anyOf' | 'oneOf',
  index: number,
  options: HistoryOptions = {},
): EditResult {
  const node = editor.getNode(nodeId);
  if (!node) return fail('Node not found');
  const list = node.children.find(child => child.key === keyword);
  if (!list || list.kind !== 'array') return fail('No such composition');
  const branch = list.children[index];
  if (!branch) return fail('No such branch');
  const group = options.group ?? newGroup('schema-remove-branch', nodeId);
  const history: HistoryOptions = { ...options, group };
  const removed = editor.remove(branch.id, history);
  if (!removed.ok) return removed;
  const remaining = editor.getNode(list.id);
  if (remaining && remaining.children.length === 0) {
    const cleaned = editor.remove(list.id, history);
    if (!cleaned.ok) return cleaned;
  }
  return { ok: true, value: undefined };
}
