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

// ─── Schema walker (§6.4): какие узлы документа являются схемами ─────────────

import type { DocumentKind, DocNode, ScalarValue } from '../document/index.js';
import { scalarTypeOf } from '../document/node.js';

/** Сведения о свойстве схемы: ключевые слова его подсхемы. */
export interface SchemaPropertyInfo {
  /** Ключевое слово type подсхемы (строка) либо null. */
  type: string | null;
  /** Ключевое слово format; null — ключа нет или он не скалярный. */
  format: string | null;
  /** Элементы ключевого слова enum. */
  enumItems: ScalarValue[];
  /** Ключ enum присутствует. */
  hasEnum: boolean;
  /** Значение default; null — значение null или ключа нет (различает hasDefault). */
  default: ScalarValue | null;
  /** Ключ default присутствует. */
  hasDefault: boolean;
  /** Скалярный тип для редактора default; null — правка недоступна. */
  defaultType: 'string' | 'integer' | 'number' | 'boolean' | 'null' | null;
  /** Локальная ссылка `$ref` подсхемы, если есть. */
  ref: string | null;
  /** Свойство входит в `required[]` родительского объекта схемы. */
  required: boolean;
}

/** Конфигурация walker'а: расширяется без правки кода. */
export interface WalkerConfig {
  /** Ключевые слова, внутри которых лежат подсхемы, с видом контейнера. */
  keywords: {
    /** Ключевое слово → карта свойств (properties, patternProperties, $defs, definitions, dependentSchemas). */
    maps: string[];
    /** Ключевое слово → одна подсхема (items, additionalProperties, not, if, then, else, contains, propertyNames). */
    single: string[];
    /** Ключевое слово → массив подсхем (allOf, anyOf, oneOf, prefixItems). */
    lists: string[];
  };
  /** Контекстные пути OpenAPI 3.x, где лежат корневые схемы. */
  openapi3Paths: string[][];
  /** Контекстные пути Swagger 2.0. */
  openapi2Paths: string[][];
}

export const DEFAULT_WALKER: WalkerConfig = {
  keywords: {
    maps: ['properties', 'patternProperties', '$defs', 'definitions', 'dependentSchemas'],
    single: ['items', 'additionalProperties', 'not', 'if', 'then', 'else', 'contains', 'propertyNames'],
    lists: ['allOf', 'anyOf', 'oneOf', 'prefixItems'],
  },
  openapi3Paths: [
    ['components', 'schemas', '*'],
    ['components', 'parameters', '*', 'schema'],
    ['components', 'headers', '*', 'schema'],
    ['components', 'requestBodies', '*', 'content', '*', 'schema'],
    ['components', 'responses', '*', 'content', '*', 'schema'],
    ['paths', '*', '*', 'parameters', '*', 'schema'],
    ['paths', '*', '*', 'requestBody', 'content', '*', 'schema'],
    ['paths', '*', '*', 'responses', '*', 'content', '*', 'schema'],
    ['paths', '*', '*', 'responses', '*', 'headers', '*', 'schema'],
  ],
  openapi2Paths: [
    ['definitions', '*'],
    ['parameters', '*', 'schema'],
    ['paths', '*', '*', 'parameters', '*', 'schema'],
    ['paths', '*', '*', 'responses', '*', 'schema'],
  ],
};

/** Аннотации свойств схем распознаются в документах этих типов. */
export function isSchemaKind(kind: DocumentKind): boolean {
  return kind === 'json-schema' || kind === 'openapi';
}

/** Скалярный ребёнок объекта по ключу: есть ли ключ и его значение. */
function scalarChild(node: DocNode, key: string): { present: boolean; value: ScalarValue } {
  const child = node.children.find(c => c.key === key);
  if (!child) return { present: false, value: null };
  return { present: true, value: child.kind === 'value' ? child.value : null };
}

/** Узел по пути от корня; null, если пути нет. */
function nodeAt(root: DocNode, path: (string | number)[]): DocNode | null {
  let node: DocNode | null = root;
  for (const segment of path) {
    if (!node) return null;
    node = node.children.find(child => (typeof segment === 'number' ? child.index === segment : child.key === segment)) ?? null;
  }
  return node;
}

/** Совпадает ли путь с шаблоном (`*` — любой сегмент). */
function matchesPattern(path: (string | number)[], pattern: (string | number)[]): boolean {
  if (path.length !== pattern.length) return false;
  return pattern.every((segment, i) => segment === '*' || path[i] === segment);
}

/** Корневые узлы-схемы документа (§6.4). */
export function schemaRoots(root: DocNode | null, kind: DocumentKind, config: WalkerConfig = DEFAULT_WALKER): DocNode[] {
  if (!root) return [];
  if (kind === 'json-schema') return [root];
  if (kind !== 'openapi') return [];
  const isSwagger2 = root.children.some(child => child.key === 'swagger');
  const patterns = isSwagger2 ? config.openapi2Paths : config.openapi3Paths;
  const out: DocNode[] = [];
  const walk = (node: DocNode): void => {
    const path = node.getPath();
    if (patterns.some(pattern => matchesPattern(path, pattern))) out.push(node);
    node.children.forEach(walk);
  };
  walk(root);
  return out;
}

/** Все узлы-схемы документа: корневые и вложенные по ключевым словам. */
export function schemaNodes(root: DocNode | null, kind: DocumentKind, config: WalkerConfig = DEFAULT_WALKER): Set<DocNode> {
  const out = new Set<DocNode>();
  const visit = (node: DocNode): void => {
    if (out.has(node)) return;
    out.add(node);
    const { maps, single, lists } = config.keywords;
    for (const child of node.children) {
      if (child.key === null) continue;
      if (maps.includes(child.key) && child.kind === 'object') child.children.forEach(visit);
      else if (single.includes(child.key) && child.kind === 'object') visit(child);
      else if (lists.includes(child.key) && child.kind === 'array') child.children.forEach(visit);
    }
  };
  schemaRoots(root, kind, config).forEach(visit);
  return out;
}

/** Свойство схемы: член объекта `properties` внутри узла-схемы. */
export function isSchemaProperty(node: DocNode, schemas: Set<DocNode>): boolean {
  const parent = node.parent;
  if (node.key === null || !parent || parent.kind !== 'object' || parent.key !== 'properties') return false;
  // Родитель properties должен сам быть узлом-схемой.
  const owner = parent.parent;
  return Boolean(owner && schemas.has(owner));
}

/** Массив `required` родительского объекта схемы. */
export function requiredList(property: DocNode): DocNode | null {
  const owner = property.parent?.parent;
  const list = owner?.children.find(child => child.key === 'required');
  return list && list.kind === 'array' ? list : null;
}

/** Входит ли имя свойства в `required[]` родителя. */
export function isRequired(property: DocNode): boolean {
  const list = requiredList(property);
  if (!list || property.key === null) return false;
  return list.children.some(item => item.kind === 'value' && item.value === property.key);
}

/** Сведения о свойстве схемы: type / format / enum / default / $ref / required. */
export function propertyInfoOf(node: DocNode): SchemaPropertyInfo | null {
  const parent = node.parent;
  if (node.key === null || !parent || parent.kind !== 'object' || parent.key !== 'properties') return null;

  const type = scalarChild(node, 'type');
  const format = scalarChild(node, 'format');
  const ref = scalarChild(node, '$ref');
  const enumChild = node.children.find(c => c.key === 'enum');
  const defaultChild = scalarChild(node, 'default');

  const typeName = typeof type.value === 'string' ? type.value : null;
  const defaultType: SchemaPropertyInfo['defaultType'] =
    typeName === 'string' || typeName === 'integer' || typeName === 'number' || typeName === 'boolean' || typeName === 'null'
      ? typeName
      : null;

  let enumItems: ScalarValue[] = [];
  if (enumChild) {
    if (enumChild.kind === 'array') enumItems = enumChild.children.filter(c => c.kind === 'value').map(c => c.value);
    else if (enumChild.kind === 'value') enumItems = [enumChild.value];
  }

  return {
    type: typeName,
    format: format.present ? (format.value === null ? null : String(format.value)) : null,
    enumItems,
    hasEnum: enumChild !== undefined,
    default: defaultChild.value,
    hasDefault: defaultChild.present,
    defaultType,
    ref: typeof ref.value === 'string' ? ref.value : null,
    required: isRequired(node),
  };
}

/** Цель локальной ссылки `$ref` (`#/components/schemas/Pet`) в документе. */
export function resolveRef(root: DocNode | null, ref: string): DocNode | null {
  if (!root || !ref.startsWith('#/')) return null;
  const path = ref
    .slice(2)
    .split('/')
    .map(segment => segment.replace(/~1/g, '/').replace(/~0/g, '~'))
    .map(segment => (/^\d+$/.test(segment) ? Number(segment) : segment));
  return nodeAt(root, path);
}

/** Значение перечисления в виде текста ячейки: null, true, 1, текст без кавычек. */
export function scalarToken(value: ScalarValue): string {
  if (value === null) return 'null';
  if (value === true) return 'true';
  if (value === false) return 'false';
  return String(value);
}

/** Текст поля enum → элементы: 'a, 1, true, null' → ['a', 1, true, null]. */
export function parseEnumItems(text: string): ScalarValue[] {
  if (text.trim() === '') return [];
  return text.split(',').map(part => tokenValue(part));
}

function tokenValue(token: string): ScalarValue {
  const t = token.trim();
  if (t === '' || t === 'null' || t === '~') return null;
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (/^[-+]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(t)) {
    const n = Number(t);
    if (Number.isFinite(n)) return n;
  }
  return t;
}

/** Текст редактора default → значение по типу свойства. */
export function parseDefaultInput(
  text: string,
  type: 'string' | 'integer' | 'number' | 'boolean' | 'null',
): { ok: true; value: ScalarValue } | { ok: false; error: string } {
  if (type === 'boolean') return { ok: true, value: text.trim() === 'true' };
  if (type === 'null') return { ok: true, value: null };
  if (type === 'integer' || type === 'number') {
    const n = Number(text.trim());
    if (text.trim() === '' || !Number.isFinite(n)) return { ok: false, error: 'A number is required' };
    if (type === 'integer' && !Number.isInteger(n)) return { ok: false, error: 'Expected an integer' };
    return { ok: true, value: n };
  }
  return { ok: true, value: text };
}

/** Тип значения для колонки Type: `type` схемы или `$ref`. */
export function schemaTypeLabel(info: SchemaPropertyInfo): string | null {
  if (info.ref) return info.ref;
  return info.type;
}

/** Значение по умолчанию для типа схемы. */
export function defaultValueOf(type: string): ScalarValue {
  switch (type) {
    case 'string':
      return '';
    case 'integer':
    case 'number':
      return 0;
    case 'boolean':
      return false;
    default:
      return null;
  }
}

/** Скалярный тип значения — для проверки соответствия схеме. */
export function scalarTypeOfValue(value: ScalarValue): string {
  return scalarTypeOf(value);
}
