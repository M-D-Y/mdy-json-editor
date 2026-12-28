// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// ─── Граф схемы (IR) для диаграммы (пакет add-schema-view) ───────────────────
// Чистая функция без DOM: строит узлы, рёбра и группы из документа-схемы.
// Разрешает локальные $ref, считает кардинальность массивов и ограничения,
// защищается от циклов: повторная ссылка становится ref-узлом без раскрытия.

import type { DocNode, ScalarValue } from '../document/index.js';
import { resolveRef, scalarToken, schemaRoots } from './schema.js';

/** Вид узла графа. */
export type SchemaNodeKind = 'root' | 'property' | 'items' | 'ref' | 'composition' | 'group';

/** Вид связи. */
export type SchemaEdgeKind = 'property' | 'items' | 'ref';

/** Узел графа схемы. */
export interface SchemaGraphNode {
  id: string;
  kind: SchemaNodeKind;
  /** Имя: ключ свойства, `Items`, `$ref: #/$defs/X`, `oneOf`. */
  name: string;
  /** Тип: object, array, string, integer, … либо null. */
  type: string | null;
  /** Ограничения строкой: `Constraints: unique`. */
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
}

/** Связь между узлами графа. */
export interface SchemaGraphEdge {
  from: string;
  to: string;
  kind: SchemaEdgeKind;
}

/** Граф схемы целиком. */
export interface SchemaGraph {
  nodes: SchemaGraphNode[];
  edges: SchemaGraphEdge[];
  /** Корневые узлы (обычно один — схема документа). */
  roots: string[];
  /** Ошибки построения: циклы, неразрешённые ссылки. */
  warnings: string[];
}

/** Ключевые слова, которые не являются свойствами. */
const NON_PROPERTY_KEYS = new Set([
  'type',
  'format',
  'enum',
  'default',
  'description',
  'title',
  'required',
  'minItems',
  'maxItems',
  'uniqueItems',
  'minimum',
  'maximum',
  'minLength',
  'maxLength',
  'pattern',
  '$schema',
  '$id',
  '$comment',
  'examples',
  'deprecated',
  'readOnly',
  'writeOnly',
]);

/** Скалярный ребёнок по ключу. */
function childValue(node: DocNode, key: string): { present: boolean; value: ScalarValue } {
  const child = node.children.find(c => c.key === key);
  if (!child) return { present: false, value: null };
  return { present: true, value: child.kind === 'value' ? child.value : null };
}

/** Числовое ключевое слово схемы. */
function numberOf(node: DocNode, key: string): number | null {
  const { value } = childValue(node, key);
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Тип схемы: `type` строкой либо по виду узла (object/array). */
function typeOf(node: DocNode): string | null {
  const { value } = childValue(node, 'type');
  if (typeof value === 'string') return value;
  if (node.kind === 'object') return 'object';
  if (node.kind === 'array') return 'array';
  return null;
}

/** Кардинальность массива по minItems / maxItems. */
export function cardinalityOf(node: DocNode): string | null {
  // Схема массива — объект с `type: "array"`, а не JSON-массив.
  if (typeOf(node) !== 'array') return null;
  const min = numberOf(node, 'minItems');
  const max = numberOf(node, 'maxItems');
  if (min === null && max === null) return '[0]+';
  if (min === 0 && max === 1) return '[0]';
  if (min === 1 && max === null) return '[0]+';
  if (min === 0 && max === null) return '[0]+';
  if (max === 1) return 'items <= 1';
  if (min !== null && max !== null) return min === max ? `${min}` : `${min}..${max}`;
  if (min !== null) return `${min}+`;
  return `0..${max}`;
}

/** Ограничения схемы строкой. */
export function constraintsOf(node: DocNode): string[] {
  const out: string[] = [];
  if (childValue(node, 'uniqueItems').value === true) out.push('unique');
  const min = numberOf(node, 'minItems');
  const max = numberOf(node, 'maxItems');
  if (typeOf(node) === 'array') {
    if (min !== null && min > 0) out.push(`minItems ${min}`);
    if (max !== null) out.push(`maxItems ${max}`);
  }
  const minLength = numberOf(node, 'minLength');
  const maxLength = numberOf(node, 'maxLength');
  if (minLength !== null) out.push(`minLength ${minLength}`);
  if (maxLength !== null) out.push(`maxLength ${maxLength}`);
  const minimum = numberOf(node, 'minimum');
  const maximum = numberOf(node, 'maximum');
  if (minimum !== null) out.push(`min ${minimum}`);
  if (maximum !== null) out.push(`max ${maximum}`);
  const pattern = childValue(node, 'pattern');
  if (pattern.present && typeof pattern.value === 'string') out.push(`pattern ${pattern.value}`);
  return out;
}

/** Значения enum. */
function enumOf(node: DocNode): ScalarValue[] {
  const child = node.children.find(c => c.key === 'enum');
  if (!child) return [];
  if (child.kind === 'array') return child.children.filter(c => c.kind === 'value').map(c => c.value);
  return child.kind === 'value' ? [child.value] : [];
}

/** Свойства объекта схемы: члены `properties`. */
function propertiesOf(node: DocNode): DocNode[] {
  const props = node.children.find(c => c.key === 'properties');
  return props && props.kind === 'object' ? props.children.filter(c => c.key !== null) : [];
}

/** Ключевые слова композиции, присутствующие у схемы. */
function compositionsOf(node: DocNode): { key: string; node: DocNode }[] {
  return node.children.filter(c => (c.key === 'oneOf' || c.key === 'anyOf' || c.key === 'allOf') && c.kind === 'array')
    .map(c => ({ key: c.key as string, node: c }));
}

/** Схема элемента массива: `items` (или `prefixItems`). */
function itemsOf(node: DocNode): DocNode | null {
  const items = node.children.find(c => c.key === 'items');
  if (items && items.kind === 'object') return items;
  const prefix = node.children.find(c => c.key === 'prefixItems');
  if (prefix && prefix.kind === 'array' && prefix.children.length > 0) return prefix.children[0];
  return null;
}

/** Обязательные имена свойств объекта схемы. */
function requiredOf(node: DocNode): Set<string> {
  const list = node.children.find(c => c.key === 'required');
  if (!list || list.kind !== 'array') return new Set();
  return new Set(list.children.filter(c => c.kind === 'value' && typeof c.value === 'string').map(c => String(c.value)));
}

/** Построитель графа с защитой от циклов. */
class GraphBuilder {
  readonly nodes: SchemaGraphNode[] = [];
  readonly edges: SchemaGraphEdge[] = [];
  readonly warnings: string[] = [];
  private readonly byId = new Map<string, SchemaGraphNode>();
  private readonly visited = new Set<string>();
  private counter = 0;

  /** Узел по документному узлу; повторный визит даёт ref-узел. */
  visit(doc: DocNode, name: string, parent: string | null, edgeKind: SchemaEdgeKind | null, required: boolean): string {
    const ref = childValue(doc, '$ref');
    const refText = typeof ref.value === 'string' ? ref.value : null;
    const baseId = `n${this.counter++}`;
    const id = baseId;

    // Цикл: схема уже раскрыта — показываем ref-узел без детей.
    if (this.visited.has(doc.id)) {
      const target = this.byId.get(doc.id)?.id ?? null;
      const node = this.makeNode(id, {
        kind: 'ref',
        name,
        type: typeOf(doc),
        doc,
        required,
        ref: refText,
        refTarget: target,
      });
      this.push(node, parent, edgeKind);
      this.warnings.push(`Cyclic reference at ${name}`);
      return id;
    }
    this.visited.add(doc.id);

    // Ссылка: узел-ссылка, цель раскрывается отдельно.
    if (refText) {
      const targetDoc = resolveRef(rootOf(doc), refText);
      const existing = targetDoc ? this.byId.get(targetDoc.id) : undefined;
      const node = this.makeNode(id, {
        kind: 'ref',
        name,
        type: null,
        doc,
        required,
        ref: refText,
        // Цель уже раскрыта раньше — ссылка ведёт к ней, не дублируя поддерево.
        refTarget: existing?.id ?? null,
      });
      this.push(node, parent, edgeKind);
      if (!targetDoc) {
        this.warnings.push(`Unresolved reference ${refText}`);
        return id;
      }
      if (existing) return id;
      const targetId = this.visit(targetDoc, refText, id, 'ref', false);
      node.refTarget = targetId;
      return id;
    }

    const props = propertiesOf(doc);
    const items = itemsOf(doc);
    const compositions = compositionsOf(doc);
    const isContainer = props.length > 0 || items !== null || compositions.length > 0;
    const node = this.makeNode(id, {
      kind: isContainer ? 'group' : 'property',
      name,
      type: typeOf(doc),
      doc,
      required,
      ref: null,
      refTarget: null,
    });
    this.push(node, parent, edgeKind);

    if (!isContainer) return id;

    const requiredNames = requiredOf(doc);
    for (const prop of props) {
      const childId = this.visit(prop, prop.key ?? String(prop.index), id, 'property', requiredNames.has(prop.key ?? ''));
      node.children.push(childId);
    }
    if (items) {
      const itemsName = cardinalityOf(doc) ?? 'Items';
      const childId = this.visit(items, itemsName, id, 'items', false);
      node.children.push(childId);
    }
    for (const composition of compositions) {
      const compId = this.visit(composition.node, composition.key, id, 'property', false);
      node.children.push(compId);
    }
    return id;
  }

  private makeNode(
    id: string,
    init: {
      kind: SchemaNodeKind;
      name: string;
      type: string | null;
      doc: DocNode;
      required: boolean;
      ref: string | null;
      refTarget: string | null;
    },
  ): SchemaGraphNode {
    const { doc } = init;
    const description = childValue(doc, 'description');
    const def = childValue(doc, 'default');
    const node: SchemaGraphNode = {
      id,
      kind: init.kind,
      name: init.name,
      type: init.type,
      constraints: constraintsOf(doc),
      enumValues: enumOf(doc),
      defaultValue: def.value,
      hasDefault: def.present,
      cardinality: cardinalityOf(doc),
      required: init.required,
      description: description.present && typeof description.value === 'string' ? description.value : null,
      refTarget: init.refTarget,
      ref: init.ref,
      schemaPath: doc.getPath(),
      children: [],
      parent: null,
      isGroup: init.kind === 'group',
    };
    this.byId.set(doc.id, node);
    return node;
  }

  private push(node: SchemaGraphNode, parent: string | null, edgeKind: SchemaEdgeKind | null): void {
    node.parent = parent;
    this.nodes.push(node);
    if (parent && edgeKind) this.edges.push({ from: parent, to: node.id, kind: edgeKind });
  }
}

/** Корень документа для узла. */
function rootOf(node: DocNode): DocNode {
  let current = node;
  while (current.parent) current = current.parent;
  return current;
}

/**
 * Граф схемы документа: узлы, рёбра, группы.
 * Для документа, не являющегося схемой, возвращается пустой граф.
 */
export function buildSchemaGraph(root: DocNode | null, kind: 'json-schema' | 'openapi' | 'data' | 'empty'): SchemaGraph {
  const builder = new GraphBuilder();
  const roots = schemaRoots(root, kind);
  const rootIds: string[] = [];
  for (const schemaRoot of roots) {
    const name = schemaRoot.key ?? 'Schema';
    rootIds.push(builder.visit(schemaRoot, name, null, null, false));
  }
  return { nodes: builder.nodes, edges: builder.edges, roots: rootIds, warnings: builder.warnings };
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
