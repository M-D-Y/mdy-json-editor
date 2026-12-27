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

import type { DocNode, ScalarValue } from '@mdy-json-editor/core';

/** Отображаемое имя строки: ключ, индекс элемента или обозначение корня. */
export function displayKey(node: DocNode): string {
  if (node.key !== null) return node.key;
  if (node.index !== null) return `[${node.index}]`;
  return '(root)';
}

/** Краткое содержимое контейнера: { 3 } или [ 10 ]. */
export function previewOf(node: DocNode): string {
  const count = node.children.length;
  return node.kind === 'array' ? `[ ${count} ]` : `{ ${count} }`;
}

/** Скаляр в виде текста для ячейки и редактора. */
export function displayValue(value: ScalarValue): string {
  if (value === null) return 'null';
  if (value === undefined) return '';
  return String(value);
}

/** Начальный текст редактора значения: null и пустая строка редактируются с пустого поля. */
export function editableValueText(value: ScalarValue): string {
  return value === null ? '' : String(value);
}

/** Тип значения как его показывает колонка Type. */
export function displayType(node: DocNode): string {
  return node.valueType;
}

/** Список скалярных типов для выбора. */
export const SCALAR_TYPES = ['string', 'integer', 'number', 'boolean', 'null'] as const;

/** Все типы, которые можно назначить узлу. */
export const VALUE_TYPES = ['string', 'integer', 'number', 'boolean', 'null', 'object', 'array'] as const;
