// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// ─── Граф схемы (IR) для диаграммы ───────────────────────────────────────────
// Чистая функция без DOM: строит узлы, рёбра и группы из документа-схемы.
// Разрешает локальные $ref (и внешние — через переданный резолвер), считает
// кардинальность, ограничения; повторная ссылка становится ref-узлом без раскрытия.
// Узлы получают стабильные ключи (docId), пригодные для выделения и правок.

import type { DocNode, ScalarValue } from '../document/index.js';
import { resolveRef, schemaRoots } from './schema.js';
import { readSchemaKeywords } from './schemaKeywords.js';

/** Вид узла графа. */
export type SchemaNodeKind = 'root' | 'property' | 'items' | 'ref' | 'composition' | 'group';

/** Вид связи. */
export type SchemaEdgeKind = 'property' | 'items' | 'ref';

/** Вид контейнера узла. */
export type SchemaContainerKind = 'object' | 'array' | 'composition';

/** Узел графа схемы. */
export interface SchemaGraphNode {
  /** Идентификатор внутри графа (эфемерный, для раскладки/рёбер). */
  id: string;
  /** Идентификатор узла документа (для правок в EditorModel). */
  docId: string;
  /** Стабильный ключ выбора: docId основного документа либо `source::docId` для внешнего. */
  key: string;
  /** Имя внешней схемы, если узел взят из подключённого файла. */
  external: string | null;
  kind: SchemaNodeKind;
  /** Имя: ключ свойства, `Items`, `$ref: #/$defs/X`, `oneOf`. */
  name: string;
  /** Эффективный тип для отображения: объявленный `type` или тип контейнера. */
  type: string | null;
  /** Объявленный `type` из документа; null — ключа нет (Any). */
  declaredType: string | null;
  /** Вид контейнера: object/array/composition; null — лист. */
  container: SchemaContainerKind | null;
  /** Есть ли у массива элементы (`items`/`prefixItems`). */
  hasItems: boolean;
  /** Ограничения строкой: `unique`, `1 <= length`, `pattern: ...`. */
  constraints: string[];
  /** Значения enum. */
  enumValues: ScalarValue[];
  /** Значение по умолчанию. */
  defaultValue: ScalarValue | null;
  hasDefault: boolean;
  /** Кардинальность массива: `[0]`, `[0]+`, `0..1`, `items <= 1`. */
  cardinality: string | null;
  /** Свойство входит в required[] родителя. */
  required: boolean;
  /** Описание из `description`. */
  description: string | null;
  /** Цель ссылки (id узла) для kind === 'ref'. */
  refTarget: string | null;
  /** Исходный `$ref`, если узел — ссылка. */
  ref: string | null;
  /** Путь в документе — для перехода к месту. */
  schemaPath: (string | number)[];
  /** Дети (для group). */
  children: string[];
  /** Родительская группа. */
  parent: string | null;
  /** Узел-контейнер (group). */
  isGroup: boolean;
  /** Корневая схема документа. */
  isRoot: boolean;
  /** Член `properties` (или элемент массива — для required/UI свойств). */
  isProperty: boolean;
  /** Определение из definitions/$defs/resourceDefinitions. */
  isDefinition: boolean;
  /** Объектный/массивный контейнер (для плейсхолдеров). */
  isObject: boolean;
  isArray: boolean;
}

/** Связь между узлами графа. */
export interface SchemaGraphEdge {
  from: string;
  to: string;
  kind: SchemaEdgeKind;
}

/** Ссылка на определение схемы для Overview. */
export interface SchemaDefinitionRef {
  name: string;
  keyword: 'definitions' | '$defs' | 'resourceDefinitions';
  docId: string;
}

/** Граф схемы целиком. */
export interface SchemaGraph {
  nodes: SchemaGraphNode[];
  edges: SchemaGraphEdge[];
  /** Корневые узлы (схема документа и нерасширенные определения). */
  roots: string[];
  /** Определения для окна Overview. */
  definitions: SchemaDefinitionRef[];
  /** Ошибки построения: циклы, неразрешённые ссылки. */
  warnings: string[];
}

/** Параметры построения графа. */
export interface SchemaGraphOptions {
  /** Разрешение внешней ссылки (`./common.json#/definitions/Address`). */
  resolveExternal?: (ref: string) => DocNode | null;
  /** Имя подключённой внешней схемы для узла (null — основной документ). */
  externalSource?: (node: DocNode) => string | null;
  /** Включать определения JSON Schema как отдельные корни (по умолчанию да). */
  includeDefinitions?: boolean;
}

/** Кардинальность массива по minItems / maxItems. */
export function cardinalityOf(node: DocNode): string | null {
  const info = readSchemaKeywords(node);
  const hasItems = node.children.some(child => child.key === 'items' || child.key === 'prefixItems');
  if (info.declaredType !== 'array' && !(info.declaredType === null && hasItems)) return null;
  const min = info.minItems;
  const max = info.maxItems;
  if (min === null && max === null) return '[0]+';
  if (min === 0 && max === 1) return '[0]';
  if (min === 1 && max === null) return '[0]+';
  if (min === 0 && max === null) return '[0]+';
  if (max === 1) return 'items <= 1';
  if (min !== null && max !== null) return min === max ? `${min}` : `${min}..${max}`;
  if (min !== null) return `${min}+`;
  return `0..${max}`;
}

/**
 * Ограничения схемы для карточки: только применимые к объявленному типу.
 * Если тип не объявлен (`Any`), показываются все присутствующие ограничения.
 */
export function constraintsOf(node: DocNode): string[] {
  const info = readSchemaKeywords(node);
  const declared = info.declaredType;
  const allow = (types: string[]): boolean => declared === null || types.includes(declared);
  const out: string[] = [];
  if (allow(['array'])) {
    if (info.uniqueItems) out.push('unique');
    if (info.minItems !== null && info.minItems > 0) out.push(`${info.minItems} <= items`);
    if (info.maxItems !== null) out.push(`items <= ${info.maxItems}`);
  }
  if (allow(['string'])) {
    if (info.minLength !== null) out.push(`${info.minLength} <= length`);
    if (info.maxLength !== null) out.push(`length <= ${info.maxLength}`);
    if (info.pattern !== null) out.push(`pattern: ${info.pattern}`);
  }
  if (allow(['number', 'integer'])) {
    if (info.minimum !== null) out.push(`min ${info.minimum}`);
    if (info.exclusiveMinimum !== null) out.push(`> ${info.exclusiveMinimum}`);
    if (info.maximum !== null) out.push(`max ${info.maximum}`);
    if (info.exclusiveMaximum !== null) out.push(`< ${info.exclusiveMaximum}`);
    if (info.multipleOf !== null) out.push(`multipleOf ${info.multipleOf}`);
  }
  if (allow(['object'])) {
    if (info.minProperties !== null) out.push(`${info.minProperties} <= properties`);
    if (info.maxProperties !== null) out.push(`properties <= ${info.maxProperties}`);
  }
  return out;
}

/** Свойства объекта схемы: члены `properties`. */
function propertiesOf(node: DocNode): DocNode[] {
  const props = node.children.find(child => child.key === 'properties');
  return props && props.kind === 'object' ? props.children.filter(child => child.key !== null) : [];
}

/** Ключевые слова композиции, присутствующие у схемы. */
function compositionsOf(node: DocNode): { key: string; node: DocNode }[] {
  return node.children
    .filter(child => (child.key === 'oneOf' || child.key === 'anyOf' || child.key === 'allOf') && child.kind === 'array')
    .map(child => ({ key: child.key as string, node: child }));
}

/** Схема элемента массива: `items` (или `prefixItems`). */
function itemsOf(node: DocNode): DocNode | null {
  const items = node.children.find(child => child.key === 'items');
  if (items && items.kind === 'object') return items;
  const prefix = node.children.find(child => child.key === 'prefixItems');
  if (prefix && prefix.kind === 'array' && prefix.children.length > 0) return prefix.children[0];
  return null;
}

/** Обязательные имена свойств объекта схемы. */
function requiredOf(node: DocNode): Set<string> {
  const list = node.children.find(child => child.key === 'required');
  if (!list || list.kind !== 'array') return new Set();
  return new Set(list.children.filter(child => child.kind === 'value' && typeof child.value === 'string').map(child => String(child.value)));
}

/** Корень документа для узла. */
function rootOf(node: DocNode): DocNode {
  let current = node;
  while (current.parent) current = current.parent;
  return current;
}

/** Построитель графа с защитой от циклов (по идентичности DocNode). */
class GraphBuilder {
  readonly nodes: SchemaGraphNode[] = [];
  readonly edges: SchemaGraphEdge[] = [];
  readonly definitions: SchemaDefinitionRef[] = [];
  readonly warnings: string[] = [];
  private readonly byDoc = new Map<DocNode, SchemaGraphNode>();
  private readonly visited = new Set<DocNode>();
  private counter = 0;
  private readonly options: SchemaGraphOptions;

  constructor(options: SchemaGraphOptions) {
    this.options = options;
  }

  /** Был ли узел уже включён в граф (например, через $ref). */
  isVisited(doc: DocNode): boolean {
    return this.visited.has(doc);
  }

  /** Идентификатор уже включённого в граф узла (например, раскрытого по $ref). */
  existingNodeId(doc: DocNode): string | null {
    return this.byDoc.get(doc)?.id ?? null;
  }

  /** Узел по документному узлу; повторный визит даёт ref-узел. */
  visit(
    doc: DocNode,
    name: string,
    parent: string | null,
    edgeKind: SchemaEdgeKind | null,
    required: boolean,
    flags: { isRoot?: boolean; isProperty?: boolean; isDefinition?: boolean } = {},
  ): string {
    const id = `n${this.counter++}`;
    const info = readSchemaKeywords(doc);

    // Цикл: схема уже раскрыта — показываем ref-узел без детей.
    if (this.visited.has(doc)) {
      const target = this.byDoc.get(doc)?.id ?? null;
      const node = this.makeNode(id, doc, {
        kind: 'ref',
        name,
        type: null,
        declaredType: null,
        container: null,
        required,
        ref: info.ref,
        refTarget: target,
        isRoot: false,
        isProperty: false,
        isDefinition: false,
      });
      this.push(node, parent, edgeKind);
      this.warnings.push(`Cyclic reference at ${name}`);
      return id;
    }
    this.visited.add(doc);

    // Ссылка: узел-ссылка, цель раскрывается отдельно.
    if (info.ref) {
      const refText = info.ref;
      const targetDoc = refText.startsWith('#/')
        ? resolveRef(rootOf(doc), refText)
        : (this.options.resolveExternal?.(refText) ?? null);
      const existing = targetDoc ? this.byDoc.get(targetDoc) : undefined;
      const node = this.makeNode(id, doc, {
        kind: 'ref',
        name,
        type: null,
        declaredType: null,
        container: null,
        required,
        ref: refText,
        refTarget: existing?.id ?? null,
        isRoot: flags.isRoot === true,
        isProperty: flags.isProperty === true,
        isDefinition: flags.isDefinition === true,
      });
      this.push(node, parent, edgeKind);
      if (!targetDoc) {
        this.warnings.push(`Unresolved reference ${refText}`);
        return id;
      }
      if (existing) return id;
      const targetId = this.visit(targetDoc, refText, id, 'ref', false, {});
      node.refTarget = targetId;
      return id;
    }

    const props = propertiesOf(doc);
    const items = itemsOf(doc);
    const compositions = compositionsOf(doc);
    const declaredType = info.declaredType;
    const isObject = declaredType === 'object' || props.length > 0;
    const isArray = declaredType === 'array' || items !== null;
    const container: SchemaContainerKind | null = isObject
      ? 'object'
      : isArray
        ? 'array'
        : compositions.length > 0
          ? 'composition'
          : null;
    const isGroup = container !== null;
    const effectiveType = declaredType ?? (isObject ? 'object' : isArray ? 'array' : null);
    const node = this.makeNode(id, doc, {
      kind: isGroup ? 'group' : 'property',
      name,
      type: effectiveType,
      declaredType,
      container,
      required,
      ref: null,
      refTarget: null,
      isRoot: flags.isRoot === true,
      isProperty: flags.isProperty === true,
      isDefinition: flags.isDefinition === true,
    });
    this.push(node, parent, edgeKind);
    if (!isGroup) return id;

    const requiredNames = requiredOf(doc);
    for (const prop of props) {
      const childId = this.visit(prop, prop.key ?? String(prop.index), id, 'property', requiredNames.has(prop.key ?? ''), {
        isProperty: true,
      });
      node.children.push(childId);
    }
    if (items) {
      const itemsName = cardinalityOf(doc) ?? 'Items';
      const childId = this.visit(items, itemsName, id, 'items', false, {});
      node.children.push(childId);
    }
    for (const composition of compositions) {
      const compId = this.visit(composition.node, composition.key, id, 'property', false, {});
      node.children.push(compId);
    }
    return id;
  }

  private makeNode(
    id: string,
    doc: DocNode,
    init: {
      kind: SchemaNodeKind;
      name: string;
      type: string | null;
      declaredType: string | null;
      container: SchemaContainerKind | null;
      required: boolean;
      ref: string | null;
      refTarget: string | null;
      isRoot: boolean;
      isProperty: boolean;
      isDefinition: boolean;
    },
  ): SchemaGraphNode {
    const info = readSchemaKeywords(doc);
    const external = this.options.externalSource?.(doc) ?? null;
    const node: SchemaGraphNode = {
      id,
      docId: doc.id,
      key: external ? `${external}::${doc.id}` : doc.id,
      external,
      kind: init.kind,
      name: init.name,
      type: init.type,
      declaredType: init.declaredType,
      container: init.container,
      hasItems: itemsOf(doc) !== null,
      constraints: constraintsOf(doc),
      enumValues: info.enumItems,
      defaultValue: info.defaultValue,
      hasDefault: info.hasDefault,
      cardinality: cardinalityOf(doc),
      required: init.required,
      description: info.description,
      refTarget: init.refTarget,
      ref: init.ref,
      schemaPath: doc.getPath(),
      children: [],
      parent: null,
      isGroup: init.kind === 'group',
      isRoot: init.isRoot,
      isProperty: init.isProperty,
      isDefinition: init.isDefinition,
      isObject: init.kind === 'group' && init.container === 'object',
      isArray: init.kind === 'group' && init.container === 'array',
    };
    this.byDoc.set(doc, node);
    return node;
  }

  private push(node: SchemaGraphNode, parent: string | null, edgeKind: SchemaEdgeKind | null): void {
    node.parent = parent;
    this.nodes.push(node);
    if (parent && edgeKind) this.edges.push({ from: parent, to: node.id, kind: edgeKind });
  }
}

/**
 * Граф схемы документа: узлы, рёбра, группы.
 * Для документа, не являющегося схемой, возвращается пустой граф.
 * Для JSON Schema в граф включаются также нерасширенные определения
 * (`definitions`, `$defs`, `resourceDefinitions`) — как отдельные корни.
 */
export function buildSchemaGraph(
  root: DocNode | null,
  kind: 'json-schema' | 'openapi' | 'data' | 'empty',
  options: SchemaGraphOptions = {},
): SchemaGraph {
  const builder = new GraphBuilder(options);
  const roots: string[] = [];
  for (const schemaRoot of schemaRoots(root, kind)) {
    const name = schemaRoot.key ?? 'Schema';
    roots.push(builder.visit(schemaRoot, name, null, null, false, { isRoot: true }));
  }
  if (root && kind === 'json-schema' && options.includeDefinitions !== false) {
    for (const mapKey of ['definitions', '$defs', 'resourceDefinitions'] as const) {
      const map = root.children.find(child => child.key === mapKey);
      if (!map || map.kind !== 'object') continue;
      for (const entry of map.children) {
        if (entry.key === null) continue;
        builder.definitions.push({ name: entry.key, keyword: mapKey, docId: entry.id });
        if (builder.isVisited(entry)) {
          const existingId = builder.existingNodeId(entry);
          if (existingId && !roots.includes(existingId)) roots.push(existingId);
          continue;
        }
        roots.push(builder.visit(entry, entry.key, null, null, false, { isDefinition: true }));
      }
    }
  }
  // Внешняя цель $ref не входит в definitions основного документа — показываем
  // её отдельным корнем, чтобы поддерево внешней схемы было видно на диаграмме.
  const rootIds = new Set(roots);
  for (const node of builder.nodes) {
    if (!node.external || node.parent === null || rootIds.has(node.id)) continue;
    const parent = builder.nodes.find(item => item.id === node.parent);
    if (parent && parent.external === null) {
      roots.push(node.id);
      rootIds.add(node.id);
    }
  }
  return { nodes: builder.nodes, edges: builder.edges, roots, definitions: builder.definitions, warnings: builder.warnings };
}

/** Текст enum для карточки: обрезка с многоточием. */
export function enumLabel(values: ScalarValue[], limit = 24): string {
  const text = values.map(scalarToken).join(', ');
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

/** Полный текст enum — для подсказки. */
export function enumTitle(values: ScalarValue[]): string {
  return values.map(scalarToken).join(', ');
}

/** Текстовое значение enum (без кавычек у строк) для подсказок. */
function scalarToken(value: ScalarValue): string {
  if (value === null) return 'null';
  if (value === true) return 'true';
  if (value === false) return 'false';
  return String(value);
}
