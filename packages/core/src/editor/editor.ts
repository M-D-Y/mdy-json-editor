// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { detectDocumentKind, detectFormat } from '../document/detect.js';
import { insertChildEdits, removeNodeEdit, replaceKeyEdit, replaceValueEdit, swapNodesEdit, type EditContext } from '../document/edits.js';
import { scalarTypeOf } from '../document/node.js';
import type { DocBackend } from '../document/backend.js';
import type {
  Diagnostic,
  DocFormat,
  DocNode,
  DocumentKind,
  EditValue,
  ParsedDoc,
  ScalarValue,
  TextPosition,
} from '../document/index.js';
import { JsonBackend } from '../document/jsonBackend.js';
import { editError, type EditError, type EditErrorCode } from './editError.js';
import { LineIndex } from '../document/lineIndex.js';
import { applyTextEdit, applyTextEdits, type TextEdit } from '../document/textEdit.js';
import { History } from './history.js';
import {
  isRequired,
  isSchemaKind,
  isSchemaProperty,
  parseDefaultInput,
  parseEnumItems,
  propertyInfoOf,
  requiredList,
  resolveRef,
  schemaNodes,
  type SchemaPropertyInfo,
} from './schema.js';
import {
  errorsToDiagnostics,
  validateData,
  validateOpenApiStructure,
  validateSchemaDocument,
  valueOf,
  type ValidationError,
} from './validation.js';

/** YAML-парсер. В MVP поддерживается только 'yaml'; другое значение приводит к 'yaml'. */
export type YamlParser = 'yaml' | 'ast';

export interface EditorOptions {
  text?: string;
  yamlParser?: YamlParser;
  /** Синтаксис документа; 'auto' — JSON или YAML по тексту, если YAML зарегистрирован. */
  format?: DocFormat | 'auto';

  /** По умолчанию развёрнуты уровни меньше этой глубины. */
  defaultDepth?: number;
  /** Максимальное число шагов истории. */
  historyLimit?: number;
  /** Внешняя схема для данных: строка JSON или (при регистрации YAML) YAML, либо объект схемы. */
  schema?: string | object;
}

export interface HistoryOptions {
  /** Не записывать в историю (например, программная замена текста). */
  record?: boolean;
  /** Шаги с одинаковой группой сливаются в один. */
  group?: string;
}

export type EditResult<T = undefined> =
  | { ok: true; value: T }
  | { ok: false; code: EditErrorCode; params?: Readonly<Record<string, string | number>>; message?: string };

export interface Selection {
  nodeId: string;
  column: string;
}

type Coerced = { ok: true; value: EditValue } | { ok: false; code: EditErrorCode; params?: Readonly<Record<string, string | number>> };

const fail = <T>(code: EditErrorCode, params?: Record<string, string | number>, message?: string): EditResult<T> =>
  message === undefined ? { ok: false, code, params } : { ok: false, code, params, message };

/** Преобразует ошибку с кодом в результат правки. */
function failError<T>(error: EditError): EditResult<T> {
  return { ok: false, code: error.code, params: error.params, message: error.message };
}

/** Приводит ввод к значению заявленного типа. */
function coerceValue(input: EditValue): Coerced {
  if (input.kind !== 'value') return { ok: true, value: input };
  const raw = input.value;
  switch (input.valueType) {
    case 'string':
      return { ok: true, value: { kind: 'value', valueType: 'string', value: raw === null ? '' : String(raw) } };
    case 'boolean':
      return { ok: true, value: { kind: 'value', valueType: 'boolean', value: raw === true || raw === 'true' } };
    case 'null':
      return { ok: true, value: { kind: 'value', valueType: 'null', value: null } };
    case 'number':
    case 'integer': {
      const n = typeof raw === 'number' ? raw : Number(String(raw ?? '').trim());
      if (String(raw ?? '').trim() === '' || !Number.isFinite(n)) return { ok: false, code: 'not-number' };
      if (input.valueType === 'integer' && !Number.isInteger(n)) return { ok: false, code: 'expected-integer' };
      return { ok: true, value: { kind: 'value', valueType: input.valueType, value: n } };
    }
  }
}

function matchesValue(node: DocNode, expected: EditValue): boolean {
  if (expected.kind !== 'value') return node.kind === expected.kind;
  if (node.kind !== 'value') return false;
  const actual = node.value as ScalarValue;
  const wanted = expected.value;
  if (wanted === null) return actual === null;
  if (typeof wanted === 'number') return actual === wanted;
  if (typeof wanted === 'boolean') return actual === wanted;
  return actual === wanted;
}

/**
 * Модель редактора: текст документа — источник истины, строки таблицы — проекция над ним.
 * Не зависит от DOM и Node.js.
 */
export class EditorModel {
  private _backend: DocBackend;
  private _text: string;
  private _doc: ParsedDoc;
  private _lines: LineIndex;
  private _overrides = new Map<string, boolean>();
  private _allExpanded: boolean | null = null;
  private _rows: DocNode[] | null = null;
  private _version = 0;
  /** Текст на момент открытия или последнего сохранения. */
  private _savedText: string;
  private _defaultDepth: number;
  private readonly _yamlParser: YamlParser;
  private _selection: Selection | null = null;
  private readonly _history: History;
  private readonly _listeners = new Set<() => void>();
  /** Последний корректный разбор: проекция таблицы при синтаксических ошибках (§7.5). */
  private _lastValid: { text: string; doc: ParsedDoc; lines: LineIndex } | null = null;
  private _kind: { kind: DocumentKind; version?: string } | null = null;
  private readonly _infoCache = new Map<string, SchemaPropertyInfo | null>();
  /** Кэш узлов-схем: пересчитывается при смене версии документа. */
  private _schemaNodes: Set<DocNode> | null = null;
  private _schemaNodesVersion = -1;
  /** Внешняя схема для данных. */
  private _schema: string | object | null;
  /** Ошибки валидации по схеме. */
  private _validationErrors: ValidationError[] = [];
  /** Таймер отложенной валидации. */
  private _validationTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: EditorOptions = {}) {
    this._text = options.text ?? '';
    this._savedText = this._text;
    const format = !options.format || options.format === 'auto' ? Object.keys(YAML_BACKENDS).length > 0 ? detectFormat(this._text) : 'json' : options.format;
    this._backend = createBackend(format);
    this._doc = this._backend.parse(this._text);
    this._lines = new LineIndex(this._text);
    if (this._doc.valid) this._lastValid = { text: this._text, doc: this._doc, lines: this._lines };
    this._defaultDepth = options.defaultDepth ?? 2;
    // Второй парсер ('ast') закладывается на после MVP: пока любой выбор приводит к 'yaml'.
    this._yamlParser = 'yaml';
    void options.yamlParser;
    this._history = new History(options.historyLimit ?? 200);
    this._schema = options.schema ?? null;
    if (this._schema !== null) this._scheduleValidation();
  }

  // ─── Состояние ─────────────────────────────────────────────────────────────

  get text(): string {
    return this._text;
  }

  get format(): DocFormat {
    return this._doc.format;
  }

  get version(): number {
    return this._version;
  }

  /** Нет синтаксических ошибок: документ можно править. */
  get valid(): boolean {
    return this._doc.valid;
  }

  get diagnostics(): readonly Diagnostic[] {
    return this._doc.diagnostics;
  }

  /** Ошибки валидации по схеме (метасхема, OpenAPI, внешняя схема). */
  get validationErrors(): readonly ValidationError[] {
    return this._validationErrors;
  }

  /** Ошибки валидации как диагностики с позициями в тексте. */
  get validationDiagnostics(): Diagnostic[] {
    if (this._validationErrors.length === 0) return [];
    return errorsToDiagnostics(this._validationErrors, this._view.doc.root, this._view.lines);
  }

  /** Внешняя схема для данных; null — не задана. */
  get schema(): string | object | null {
    return this._schema;
  }

  /** Задаёт внешнюю схему и запускает валидацию. */
  setSchema(schema: string | object | null): void {
    this._schema = schema;
    this._scheduleValidation();
  }

  /** Запускает валидацию по схеме и сообщает результат через subscribe. */
  async validate(): Promise<readonly ValidationError[]> {
    const view = this._view;
    const kind = this.documentKind;
    const result: ValidationError[] = [];
    if (kind.kind === 'json-schema') {
      result.push(...(await validateSchemaDocument(view.doc.root)).errors);
    } else if (kind.kind === 'openapi') {
      result.push(...validateOpenApiStructure(view.doc.root, kind.kind, kind.version).errors);
    }
    if (this._schema !== null) {
      const schema = typeof this._schema === 'string' ? parseSchemaText(this._schema) : this._schema;
      if (schema !== undefined) result.push(...(await validateData(valueOf(view.doc.root), schema)).errors);
    }
    this._validationErrors = result;
    this._emit();
    return result;
  }

  get documentKind(): { kind: DocumentKind; version?: string } {
    if (!this._kind) this._kind = detectDocumentKind(this._view.doc.root);
    return this._kind;
  }

  get defaultDepth(): number {
    return this._defaultDepth;
  }

  /** Используемый YAML-парсер. */
  get yamlParser(): YamlParser {
    return this._yamlParser;
  }

  get selection(): Selection | null {
    return this._selection;
  }

  get canUndo(): boolean {
    return this._history.canUndo;
  }

  get canRedo(): boolean {
    return this._history.canRedo;
  }

  get parseMs(): number {
    return this._doc.parseMs;
  }

  /** Текст на момент последнего сохранения (или открытия) — для признака «изменено». */
  get savedText(): string {
    return this._savedText;
  }

  /** Есть ли несохранённые изменения. */
  get dirty(): boolean {
    return this._text !== this._savedText;
  }

  /** Отмечает текущий текст сохранённым (после записи файла). */
  markSaved(): void {
    if (this._savedText === this._text) return;
    this._savedText = this._text;
    this._emit();
  }

  subscribe(listener: () => void): () => void {
    this._listeners.add(listener);
    return () => {
      this._listeners.delete(listener);
    };
  }

  select(selection: Selection | null): void {
    this._selection = selection;
    this._emit();
  }

  /** Заменяет текст целиком (ввод в текстовом виде, открытие файла). */
  setText(text: string, options: HistoryOptions = {}): void {
    if (text === this._text) return;
    const prev = this._text;
    this._install(text);
    if (options.record === false) this._history.clear();
    else this._history.record(prev, text, options.group);
    this._emit();
  }

  setFormat(format: DocFormat): void {
    if (format === this._doc.format) return;
    this._backend = createBackend(format);
    this._install(this._text);
    this._emit();
  }

  setDefaultDepth(depth: number): void {
    this._defaultDepth = depth;
    this._rows = null;
    this._emit();
  }

  // ─── Структура ─────────────────────────────────────────────────────────────

  getNode(id: string): DocNode | undefined {
    return this._view.doc.index.get(id);
  }

  /** Видимые строки таблицы с учётом развёрнутости. */
  getRows(): DocNode[] {
    if (!this._rows) {
      this._rows = [];
      if (this._view.doc.root) this._collect(this._view.doc.root);
    }
    return this._rows;
  }

  isExpanded(id: string): boolean {
    const node = this._view.doc.index.get(id);
    return node ? this._isExpanded(node) : false;
  }

  expand(id: string): void {
    this._setExpanded(id, true);
  }

  collapse(id: string): void {
    this._setExpanded(id, false);
  }

  toggle(id: string): void {
    const node = this._view.doc.index.get(id);
    if (node) this._setExpanded(id, !this._isExpanded(node));
  }

  /** Разворачивает узел и всех его потомков. */
  expandDeep(id: string): void {
    const node = this._view.doc.index.get(id);
    if (node) this._applyDeep(node, true);
  }

  /** Сворачивает узел со всеми потомками. */
  collapseDeep(id: string): void {
    const node = this._view.doc.index.get(id);
    if (node) this._applyDeep(node, false);
  }

  expandAll(): void {
    this._allExpanded = true;
    this._overrides.clear();
    this._rows = null;
    this._emit();
  }

  collapseAll(): void {
    this._allExpanded = false;
    this._overrides.clear();
    this._rows = null;
    this._emit();
  }

  /** Позиция начала узла в тексте. */
  positionOf(id: string): TextPosition | null {
    const node = this._view.doc.index.get(id);
    return node ? this._view.lines.position(node.range.start) : null;
  }

  positionAt(offset: number): TextPosition {
    return this._lines.position(offset);
  }

  /** Самый глубокий видимый узел, содержащий смещение. */
  nodeAt(offset: number): DocNode | null {
    let best: DocNode | null = null;
    for (const row of this.getRows()) {
      const r = row.range;
      const end = row.parent === null ? r.nodeEnd : Math.max(r.valueEnd, r.start);
      if (r.start <= offset && offset <= end && (!best || row.depth > best.depth)) best = row;
    }
    return best;
  }

  // ─── Правки ────────────────────────────────────────────────────────────────

  setValue(id: string, input: EditValue, options: HistoryOptions = {}): EditResult {
    const node = this._doc.index.get(id);
    const error = this._editableError(node);
    if (error || !node) return failError(error ?? editError('node-not-found'));
    const coerced = coerceValue(input);
    if (!coerced.ok) return fail(coerced.code, coerced.params);
    const edit = replaceValueEdit(this._context(), node, this._backend.serializeValue(coerced.value));
    return this._transact([edit], next => {
      const result = next.index.get(id);
      return result && matchesValue(result, coerced.value)
        ? null
        : { ok: false, code: 'edit-not-applied' };
    }, options);
  }

  setKey(id: string, newKey: string, options: HistoryOptions = {}): EditResult<{ id: string }> {
    const node = this._doc.index.get(id);
    const error = this._editableError(node);
    if (error || !node) return failError(error ?? editError('node-not-found'));
    if (node.key === null) return fail('array-items-no-key');
    if (newKey.trim() === '') return fail('key-empty');
    if (newKey === node.key) return { ok: true, value: { id } };
    const parent = node.parent ?? undefined;
    if (!parent) return fail('parent-not-found');
    if (parent.children.some(c => c !== node && c.key === newKey)) {
      return fail('key-exists', { key: newKey });
    }
    if (this._doc.format === 'yaml' && newKey === '<<') return fail('key-reserved-merge');
    const edit = replaceKeyEdit(node, this._backend.serializeKey(newKey));
    const at = node.index ?? -1;
    return this._transact([edit], next => {
      const result = next.index.get(parent.id);
      const child = result?.children[at];
      return child && child.key === newKey
        ? { ok: true, value: { id: child.id } }
        : { ok: false, code: 'edit-not-applied' };
    }, options);
  }

  remove(id: string, options: HistoryOptions = {}): EditResult {
    const node = this._doc.index.get(id);
    const error = this._editableError(node);
    if (error || !node) return failError(error ?? editError('node-not-found'));
    const owner = node.parent;
    if (!owner) return fail('root-remove');
    const ownerId = owner.id;
    const count = owner.children.length;
    const edits = removeNodeEdit(this._context(), node);
    return this._transact(edits, next => {
      const parent = next.index.get(ownerId);
      return parent && parent.children.length === count - 1
        ? null
        : { ok: false, code: 'edit-not-applied' };
    }, options);
  }

  /** Меняет узел местами с соседним выше или ниже; возвращает идентификатор узла на новом месте. */
  move(id: string, direction: 'up' | 'down', options: HistoryOptions = {}): EditResult<{ id: string }> {
    const node = this._doc.index.get(id);
    const error = this._editableError(node);
    if (error || !node) return failError(error ?? editError('node-not-found'));
    const owner = node.parent;
    const index = node.index ?? -1;
    if (!owner || index < 0) return fail('root-move');
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= owner.children.length) return fail('move-edge', { direction });
    const sibling = owner.children[target];
    // Верхний из двух соседей вырезается и ставится сразу после нижнего.
    const edits = swapNodesEdit(this._context(), direction === 'up' ? sibling : node, direction === 'up' ? node : sibling);
    if (!edits) return fail('move-unsupported');
    const ownerId = owner.id;
    const key = node.key;
    const source = this._text.slice(node.range.start, node.range.nodeEnd);
    return this._transact(edits, (next, nextText) => {
      const parent = next.index.get(ownerId);
      const moved = parent?.children[target];
      // Для элемента объекта сверяется ключ, для элемента массива — исходный текст значения.
      const same = moved && (key !== null ? moved.key === key : nextText.slice(moved.range.start, moved.range.nodeEnd) === source);
      return same ? { ok: true, value: { id: moved.id } } : { ok: false, code: 'edit-not-applied' };
    }, options);
  }


  /**
   * Добавляет поле объекту или элемент массиву; пустое значение `key:` становится контейнером.
   * beforeId задаёт узел, перед которым вставляется новый.
   */
  insertChild(
    parentId: string,
    child: { key?: string; value: EditValue },
    place: { beforeId?: string } = {},
    options: HistoryOptions = {},
  ): EditResult<{ id: string }> {
    const parent = this._doc.index.get(parentId);
    const error = this._editableError(parent);
    if (error || !parent) return failError(error ?? editError('node-not-found'));
    if (parent.kind === 'value' && parent.valueType !== 'null') return fail('scalar-children');
    if (parent.parent === null && parent.kind === 'value') return fail('child-set-value-root');
    const targetKind = parent.kind === 'array' ? 'array' : 'object';
    const isMap = targetKind === 'object';

    let key: string | null = null;
    if (isMap) {
      key = child.key ?? '';
      if (key.trim() === '') return fail('key-empty');
      if (parent.children.some(c => c.key === key)) return fail('key-exists', { key });
      if (this._doc.format === 'yaml' && key === '<<') return fail('key-reserved-merge');
    } else if (child.key !== undefined) {
      return fail('array-items-no-key');
    }

    const coerced = coerceValue(child.value);
    if (!coerced.ok) return fail(coerced.code, coerced.params);
    const valueText = this._backend.serializeValue(coerced.value);
    const childLine = isMap ? `${this._backend.serializeKey(key as string)}: ${valueText}` : valueText;

    const before = place.beforeId ? this._doc.index.get(place.beforeId) : undefined;
    if (place.beforeId && (!before || before.parent !== parent)) return fail('insert-position-not-found');
    const at = before ? (before.index ?? 0) : parent.children.length;

    const edits = insertChildEdits(this._context(), parent, childLine, before);
    if (edits.length === 0) return fail('cannot-insert');
    return this._transact(edits, next => {
      const result = next.index.get(parentId);
      const added = result?.children[at];
      if (!result || result.kind !== targetKind || !added) return { ok: false, code: 'edit-not-applied' };
      if (isMap && added.key !== key) return { ok: false, code: 'edit-not-applied' };
      return matchesValue(added, coerced.value)
        ? { ok: true, value: { id: added.id } }
        : { ok: false, code: 'edit-not-applied' };
    }, options);
  }

  // ─── Свойства схем (этап 5) ─────────────────────────────────────────────────

  /**
   * Ключевые слова подсхемы свойства (format / enum / default); узел — член `properties`.
   * В документах без схемы и для прочих узлов — null. Кэш сбрасывается при каждой установке текста.
   */
  getPropertyInfo(id: string): SchemaPropertyInfo | null {
    if (this._infoCache.has(id)) return this._infoCache.get(id) ?? null;
    let info: SchemaPropertyInfo | null = null;
    if (isSchemaKind(this.documentKind.kind)) {
      const node = this._view.doc.index.get(id);
      if (node && isSchemaProperty(node, this._schemaNodeSet())) info = propertyInfoOf(node);
    }
    this._infoCache.set(id, info);
    return info;
  }

  /** Узлы-схемы документа по walker'у (§6.4); кэш по версии документа. */
  private _schemaNodeSet(): Set<DocNode> {
    if (this._schemaNodes && this._schemaNodesVersion === this._version) return this._schemaNodes;
    const view = this._view;
    this._schemaNodes = schemaNodes(view.doc.root, this.documentKind.kind);
    this._schemaNodesVersion = this._version;
    return this._schemaNodes;
  }

  /** Цель локальной ссылки `$ref` этого узла (или самого узла, если он — `$ref`). */
  resolveRef(id: string): DocNode | null {
    const node = this._view.doc.index.get(id);
    if (!node) return null;
    const info = this.getPropertyInfo(id);
    const ref = info?.ref ?? (node.children.find(child => child.key === '$ref')?.value as string | undefined);
    if (typeof ref !== 'string') return null;
    return resolveRef(this._view.doc.root, ref);
  }

  /**
   * Галочка Required у свойства схемы (§7.4): имя добавляется в `required[]`
   * родительского объекта схемы или удаляется из него; массив создаётся при необходимости.
   */
  setRequired(id: string, required: boolean, options: HistoryOptions = {}): EditResult {
    const node = this._doc.index.get(id);
    const error = this._editableError(node);
    if (error || !node) return failError(error ?? editError('node-not-found'));
    if (!isSchemaKind(this.documentKind.kind)) return fail('required-only-schema');
    if (!isSchemaProperty(node, this._schemaNodeSet())) return fail('not-schema-property');
    const owner = node.parent?.parent;
    if (!owner || node.key === null) return fail('parent-schema-missing');
    if (isRequired(node) === required) return { ok: true, value: undefined };

    const list = requiredList(node);
    if (required) {
      const value = { kind: 'value', valueType: 'string', value: node.key } as const;
      if (list) {
        const result = this.insertChild(list.id, { value }, {}, options);
        return result.ok ? { ok: true, value: undefined } : result;
      }
      // Массива нет: создаём его и добавляем имя одним шагом истории.
      const group = options.group ?? `required:${owner.id}:${Date.now()}`;
      // Массив создаётся сразу с именем: пустой [] записался бы flow-стилем и остался бы таким.
      const created = this._insertArrayWithItem(owner, 'required', node.key, { ...options, group });
      if (!created.ok) return created;
      return { ok: true, value: undefined };
    }
    if (!list) return { ok: true, value: undefined };
    const item = list.children.find(child => child.kind === 'value' && child.value === node.key);
    if (!item) return { ok: true, value: undefined };
    // Последнее имя — удаляется вместе с опустевшим массивом required.
    if (list.children.length === 1) return this.remove(list.id, options);
    return this.remove(item.id, options);
  }

  /**
   * Правка аннотации свойства схемы. `value === null` или пустая строка удаляют ключ;
   * enum разбирается из списка через запятую. Одна правка — по возможности один шаг истории.
   */
  setPropertyField(
    id: string,
    field: 'format' | 'enum' | 'default',
    value: string | null,
    options: HistoryOptions = {},
  ): EditResult {
    const node = this._doc.index.get(id);
    const error = this._editableError(node);
    if (error || !node) return failError(error ?? editError('node-not-found'));
    if (!isSchemaKind(this.documentKind.kind)) return fail('schema-annotations-only');

    if (field === 'format') {
      if (value === null || value.trim() === '') return this._removeChildKey(node, 'format', options);
      return this._setChildScalar(node, 'format', { kind: 'value', valueType: 'string', value }, options);
    }

    if (field === 'default') {
      if (value === null || value.trim() === '') return this._removeChildKey(node, 'default', options);
      const type = propertyInfoOf(node)?.defaultType ?? null;
      if (!type) return fail('default-scalar-properties-only');
      const parsed = parseDefaultInput(value, type);
      if (!parsed.ok) return fail(parsed.code === 'not-number' ? 'not-number' : 'expected-integer');
      const valueType = parsed.value === null ? 'null' : scalarTypeOf(parsed.value);
      return this._setChildScalar(node, 'default', { kind: 'value', valueType, value: parsed.value }, options);
    }

    // enum
    const child = node.children.find(c => c.key === 'enum');
    const items = value === null || value.trim() === '' ? [] : parseEnumItems(value);
    if (items.length === 0) return this._removeChildKey(node, 'enum', options);
    const flow = `[${items.map(v => this._backend.serializeValue({ kind: 'value', valueType: scalarTypeOf(v), value: v })).join(', ')}]`;
    if (child) return this._replaceWithText(child.id, flow, options);
    // Ключа нет: создаём пустой массив и записываем в него элементы одним шагом истории.
    const group = options.group ?? `schema-enum:${id}:${Date.now()}`;
    const created = this.insertChild(node.id, { key: 'enum', value: { kind: 'array' } }, {}, { ...options, group });
    if (!created.ok) return created;
    return this._replaceWithText(created.value.id, flow, { ...options, group });
  }

  /**
   * Устанавливает или удаляет ключевое слово-ребёнок объекта-схемы.
   * `valueText` — готовый JSON-фрагмент значения (JSON.stringify); null удаляет ключ.
   * Возвращает id созданного/обновлённого узла значения.
   */
  setKeyword(id: string, key: string, valueText: string | null, options: HistoryOptions = {}): EditResult<{ id: string }> {
    const node = this._doc.index.get(id);
    const error = this._editableError(node);
    if (error || !node) return failError(error ?? editError('node-not-found'));
    if (node.kind !== 'object') return fail('schema-node-not-object');
    if (key.trim() === '' || key !== key.trim()) return fail('keyword-empty-or-spaces');
    const child = node.children.find(item => item.key === key);
    if (valueText === null) {
      if (!child) return { ok: true, value: { id } };
      const removed = this.remove(child.id, options);
      return removed.ok ? { ok: true, value: { id } } : removed;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(valueText);
    } catch {
      return fail('invalid-json');
    }
    const verify = (next: ParsedDoc): EditResult<{ id: string }> | null => {
      const updated = next.index.get(id)?.children.find(item => item.key === key);
      if (!updated) return { ok: false, code: 'edit-not-applied' };
      return JSON.stringify(valueOf(updated)) === JSON.stringify(parsed)
        ? { ok: true, value: { id: updated.id } }
        : { ok: false, code: 'edit-not-applied' };
    };
    if (child) {
      const childError = this._editableError(child);
      if (childError) return failError<{ id: string }>(childError);
      const edit = replaceValueEdit(this._context(), child, valueText);
      return this._transact([edit], verify, options);
    }
    const line = `${this._backend.serializeKey(key)}: ${valueText}`;
    const edits = insertChildEdits(this._context(), node, line);
    if (edits.length === 0) return fail('cannot-insert');
    return this._transact(edits, verify, options);
  }

  /**
   * Вставляет ребёнка-объект с готовым JSON-фрагментом значения (например, при
   * восстановлении неактивного свойства из сессионного снимка Specified).
   */
  insertRawChild(
    parentId: string,
    key: string,
    valueText: string,
    options: HistoryOptions & { beforeId?: string } = {},
  ): EditResult<{ id: string }> {
    const parent = this._doc.index.get(parentId);
    const error = this._editableError(parent);
    if (error || !parent) return failError(error ?? editError('node-not-found'));
    if (parent.kind !== 'object') return fail('parent-not-object');
    if (key.trim() === '') return fail('key-empty');
    if (this._doc.format === 'yaml' && key === '<<') return fail('key-reserved-merge');
    if (parent.children.some(child => child.key === key)) return fail('key-exists', { key });
    let parsed: unknown;
    try {
      parsed = JSON.parse(valueText);
    } catch {
      return fail('invalid-json');
    }
    const { beforeId, ...history } = options;
    const before = beforeId ? this._doc.index.get(beforeId) : undefined;
    if (beforeId && (!before || before.parent !== parent)) return fail('insert-position-not-found');
    const line = `${this._backend.serializeKey(key)}: ${valueText}`;
    const edits = insertChildEdits(this._context(), parent, line, before);
    if (edits.length === 0) return fail('cannot-insert');
    return this._transact(
      edits,
      next => {
        const updated = next.index.get(parentId)?.children.find(child => child.key === key);
        if (!updated) return { ok: false, code: 'edit-not-applied' };
        return JSON.stringify(valueOf(updated)) === JSON.stringify(parsed)
          ? { ok: true, value: { id: updated.id } }
          : { ok: false, code: 'edit-not-applied' };
      },
      history,
    );
  }

  /** Вставляет или заменяет скалярного ребёнка объекта. */
  private _setChildScalar(node: DocNode, key: string, value: EditValue, options: HistoryOptions): EditResult {
    const child = node.children.find(c => c.key === key);
    if (child) return this.setValue(child.id, value, options);
    const created = this.insertChild(node.id, { key, value }, {}, options);
    return created.ok ? { ok: true, value: undefined } : created;
  }

  /**
   * Вставляет в объект новое поле-массив сразу с одним строковым элементом.
   * Текст поля пишется в блочном стиле документа, а не как пустой `[]`.
   */
  private _insertArrayWithItem(owner: DocNode, key: string, item: string, options: HistoryOptions): EditResult {
    const parentError = this._editableError(owner);
    if (parentError) return failError(parentError);
    if (owner.kind !== 'object') return fail('parent-not-object');
    if (owner.children.some(child => child.key === key)) return fail('key-exists', { key });
    const eol = this._doc.eol;
    const unit = this._doc.indentUnit;
    const itemText = this._backend.serializeValue({ kind: 'value', valueType: 'string', value: item });
    // JSON и flow-стиль YAML: массив в той же строке; блочный YAML: элементы строками.
    const isJson = this._doc.format === 'json';
    if (isJson || owner.meta.flow === true) {
      const childLine = `${this._backend.serializeKey(key)}: [${itemText}]`;
      const edits = insertChildEdits(this._context(), owner, childLine);
      if (edits.length === 0) return fail('cannot-insert');
      return this._transact(edits, next => {
        const result = next.index.get(owner.id);
        const added = result?.children.find(child => child.key === key);
        return added && added.kind === 'array' && added.children.length === 1
          ? { ok: true, value: undefined }
          : { ok: false, code: 'edit-not-applied' };
      }, options);
    }
    // Отступ поля берётся у первого существующего ребёнка.
    const first = owner.children[0];
    const indent = first ? this._text.slice(this._lines.lineStart(first.range.start), first.range.start) : '';
    const itemIndent = indent + unit;
    const childLine = `${this._backend.serializeKey(key)}:${eol}${itemIndent}- ${itemText}`;
    const edits = insertChildEdits(this._context(), owner, childLine);
    if (edits.length === 0) return fail('cannot-insert');
    return this._transact(edits, next => {
      const result = next.index.get(owner.id);
      const added = result?.children.find(child => child.key === key);
      return added && added.kind === 'array' && added.children.length === 1
        ? { ok: true, value: undefined }
        : { ok: false, code: 'edit-not-applied' };
    }, options);
  }

  /** Удаляет ребёнка с заданным ключом; отсутствующий ключ считается успехом. */
  private _removeChildKey(node: DocNode, key: string, options: HistoryOptions): EditResult {
    const child = node.children.find(c => c.key === key);
    if (!child) return { ok: true, value: undefined };
    return this.remove(child.id, options);
  }

  /** Заменяет значение узла произвольным однострочным текстом (например, flow-массивом enum). */
  private _replaceWithText(id: string, valueText: string, options: HistoryOptions = {}): EditResult {
    const node = this._doc.index.get(id);
    const error = this._editableError(node);
    if (error || !node) return failError(error ?? editError('node-not-found'));
    const edit = replaceValueEdit(this._context(), node, valueText);
    return this._transact([edit], next => (next.index.has(id) ? null : { ok: false, code: 'edit-not-applied' }), options);
  }

  // ─── История ───────────────────────────────────────────────────────────────

  undo(): boolean {
    return this._replay(this._history.popUndo());
  }

  redo(): boolean {
    return this._replay(this._history.popRedo());
  }

  // ─── Внутреннее ────────────────────────────────────────────────────────────

  /** Документ для проекции и позиций: текущий, а при синтаксических ошибках — последний корректный. */
  private get _view(): { doc: ParsedDoc; lines: LineIndex } {
    return this._doc.valid || !this._lastValid ? { doc: this._doc, lines: this._lines } : this._lastValid;
  }

  private _isExpanded(node: DocNode): boolean {
    // Пустой контейнер тоже можно развернуть: у массива это даёт пустое состояние таблицы.
    if (node.children.length === 0 && node.kind === 'value') return false;
    const override = this._overrides.get(node.id);
    if (override !== undefined) return override;
    if (this._allExpanded !== null) return this._allExpanded;
    return node.depth < this._defaultDepth;
  }

  private _collect(node: DocNode): void {
    node.expanded = this._isExpanded(node);
    (this._rows as DocNode[]).push(node);
    if (node.expanded) node.children.forEach(c => this._collect(c));
  }

  private _setExpanded(id: string, value: boolean): void {
    const node = this._view.doc.index.get(id);
    if (!node || node.kind === 'value' || this._isExpanded(node) === value) return;
    this._overrides.set(id, value);
    this._rows = null;
    this._emit();
  }

  private _applyDeep(node: DocNode, value: boolean): void {
    if (node.children.length > 0) this._overrides.set(node.id, value);
    node.children.forEach(c => this._applyDeep(c, value));
    this._rows = null;
    this._emit();
  }

  private _editableError(node: DocNode | undefined): EditError | undefined {
    if (!this._doc.valid) return editError('document-syntax');
    if (!node) return editError('node-not-found');
    if (node.readonly) return editError('node-readonly');
    return undefined;
  }

  private _context(): EditContext {
    return { text: this._text, doc: this._doc, lines: this._lines };
  }

  /** Применяет правки, проверяет результат повторным разбором и фиксирует изменение. */
  private _transact<T>(
    edits: TextEdit[],
    verify: (next: ParsedDoc, nextText: string) => EditResult<T> | null,
    options: HistoryOptions,
  ): EditResult<T> {
    let nextText: string;
    try {
      nextText = applyTextEdits(this._text, edits);
    } catch (e) {
      return fail('other', undefined, e instanceof Error ? e.message : String(e));
    }
    const next = this._backend.parse(nextText);
    if (!next.valid) return fail('invalid-document');
    const checked = verify(next, nextText);
    if (checked && !checked.ok) return checked;
    const prev = this._text;
    this._install(nextText, next);
    if (options.record === false) this._history.clear();
    else this._history.record(prev, nextText, options.group);
    this._emit();
    return checked ? { ok: true, value: checked.value } : { ok: true, value: undefined as T };
  }

  private _replay(edit: TextEdit | undefined): boolean {
    if (!edit) return false;
    this._install(applyTextEdit(this._text, edit));
    this._emit();
    return true;
  }

  private _install(text: string, doc?: ParsedDoc): void {
    this._text = text;
    this._doc = doc ?? this._backend.parse(text);
    this._lines = new LineIndex(text);
    if (this._doc.valid) this._lastValid = { text, doc: this._doc, lines: this._lines };
    this._kind = null;
    this._infoCache.clear();
    this._rows = null;
    this._version++;
  }

  private _emit(): void {
    this._version++;
    this._listeners.forEach(listener => listener());
    // Документ-схема и OpenAPI валидируются сами; данные — только при заданной внешней схеме.
    const kind = this.documentKind.kind;
    if (this._schema !== null || kind === 'json-schema' || kind === 'openapi') this._scheduleValidation();
  }

  /** Отложенная валидация: не чаще одного раза за 200 мс. */
  private _scheduleValidation(): void {
    if (this._validationTimer !== null) clearTimeout(this._validationTimer);
    this._validationTimer = setTimeout(() => {
      this._validationTimer = null;
      void this.validate();
    }, 200);
  }
}

/** Разбирает текст схемы (JSON или YAML); при ошибке возвращает undefined. */
/** Разбирает JSON-схему; при ошибке возвращает undefined. */
function parseSchemaText(text: string): object | undefined {
  const trimmed = text.trim();
  if (trimmed === '') return undefined;
  try {
    if (/^[[{]/.test(trimmed)) return JSON.parse(trimmed) as object;
  } catch { /* не JSON */ }
  const yaml = Object.values(YAML_BACKENDS)[0];
  if (!yaml?.parseSchema) return undefined;
  try { const parsed = yaml.parseSchema(trimmed); return parsed && typeof parsed === 'object' ? parsed : undefined; } catch { return undefined; }
}

/** Зарегистрированный YAML-бэкенд (опциональный вход core/yaml). */
export interface YamlBackendRegistration { create(): DocBackend; parseSchema?(text: string): unknown; }
const YAML_BACKENDS: Record<string, YamlBackendRegistration> = {};
/** Регистрирует YAML-бэкенд для createEditor; вызывается при импорте @mdy-json-editor/core/yaml. */
export function registerYamlBackend(registration: YamlBackendRegistration): void { YAML_BACKENDS.yaml = registration; }
function createBackend(format: DocFormat): DocBackend {
  if (format === 'json') return new JsonBackend();
  const yaml = YAML_BACKENDS.yaml;
  if (!yaml) throw new Error('YAML is not enabled; import @mdy-json-editor/core/yaml');
  return yaml.create();
}

export function createEditor(options: EditorOptions = {}): EditorModel {
  return new EditorModel(options);
}
