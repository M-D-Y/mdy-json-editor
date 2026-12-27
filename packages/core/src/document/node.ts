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

import type { DocNode, NodeKind, NodeMeta, NodePath, ScalarType, ScalarValue, SourceRange, ValueType } from './types.js';

/** Исходные данные для создания узла. */
export interface NodeSpec {
  key: string | null;
  index: number | null;
  kind: NodeKind;
  valueType: ValueType;
  value: ScalarValue;
  range: SourceRange;
  meta?: NodeMeta;
  readonly?: boolean;
}

/** Общие пустые значения для листьев: на больших документах свой массив и объект на узел слишком дороги. */
const NO_CHILDREN: DocNode[] = Object.freeze([]) as unknown as DocNode[];
const NO_META: NodeMeta = Object.freeze({}) as NodeMeta;

/** Ключ из букв, цифр, знака подчёркивания и доллара — как JSON.stringify, но без вызова. */
const PLAIN_KEY = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** Сегмент пути в том же виде, что даёт JSON.stringify, но без вызова для типичных ключей и индексов. */
function segmentKey(segment: string | number | null): string {
  if (typeof segment === 'number') return String(segment);
  if (typeof segment === 'string' && PLAIN_KEY.test(segment)) return `"${segment}"`;
  return JSON.stringify(segment);
}

/**
 * Создаёт узлы, назначает идентификаторы и держит индекс всех узлов документа.
 * Идентификатор — сериализованный путь; для повторяющихся ключей добавляется порядковый номер.
 * Узлы — простые объекты: на больших документах создание accessor'ов и замыканий на узел слишком дорого.
 */
export class NodeRegistry {
  readonly index = new Map<string, DocNode>();
  /** Счётчики повторяющихся ключей: родитель → сериализованный сегмент → число. */
  private readonly seen = new Map<DocNode, Map<string, number>>();

  create(parent: DocNode | null, spec: NodeSpec): DocNode {
    let id = '[]';
    let pathKey = '[]';
    if (parent) {
      const encoded = segmentKey(spec.key ?? spec.index);
      let counters = this.seen.get(parent);
      if (!counters) {
        counters = new Map();
        this.seen.set(parent, counters);
      }
      const occurrence = counters.get(encoded) ?? 0;
      counters.set(encoded, occurrence + 1);
      pathKey = parent.pathKey === '[]' ? `[${encoded}]` : `${parent.pathKey.slice(0, -1)},${encoded}]`;
      id = occurrence ? `${pathKey}#${occurrence}` : pathKey;
    }
    const node: DocNode = {
      id,
      pathKey,
      parent,
      getPath,
      depth: parent ? parent.depth + 1 : 0,
      key: spec.key,
      index: spec.index,
      kind: spec.kind,
      valueType: spec.valueType,
      value: spec.value,
      range: spec.range,
      children: NO_CHILDREN,
      meta: spec.meta ?? NO_META,
      readonly: spec.readonly === true || parent?.readonly === true,
      expanded: false,
    };
    this.index.set(id, node);
    if (parent) {
      // У родителя появляется первый ребёнок — ему нужен собственный массив.
      if (parent.children === NO_CHILDREN) parent.children = [];
      parent.children.push(node);
    }
    return node;
  }
}

/** Путь узла: путь родителя плюс собственный ключ или индекс. */
function getPath(this: DocNode): NodePath {
  const parent = this.parent;
  const tail = this.key ?? this.index ?? null;
  return parent ? [...parent.getPath(), tail as string | number] : [];
}

/** Тип скаляра по значению. */
export function scalarTypeOf(value: ScalarValue): ScalarType {
  if (value === null) return 'null';
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number';
  return 'string';
}
