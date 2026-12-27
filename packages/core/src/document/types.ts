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

// ─── Типы документной модели ──────────────────────────────────────────────────
// Источник истины — текст документа; узлы и строки таблицы — проекция над ним.

/** Формат (синтаксис) документа. */
export type DocFormat = 'json' | 'yaml';

/** Тип документа по содержимому. */
export type DocumentKind = 'empty' | 'data' | 'json-schema' | 'openapi';

/** Вид узла. */
export type NodeKind = 'object' | 'array' | 'value';

/** Тип скалярного значения. */
export type ScalarType = 'string' | 'number' | 'integer' | 'boolean' | 'null';

/** Скалярное значение. */
export type ScalarValue = string | number | boolean | null;

/** Тип значения узла: тип скаляра либо вид контейнера. */
export type ValueType = ScalarType | 'object' | 'array';

/** Путь узла: ключи объекта и индексы массива. */
export type NodePath = (string | number)[];

/** Серьёзность сообщения. */
export type Severity = 'error' | 'warning';

/** Положение в тексте (смещения — в кодовых единицах JS-строки). */
export interface SourceRange {
  /** Начало узла: ключ для члена объекта, значение в остальных случаях. */
  start: number;
  /** Начало значения. */
  valueStart: number;
  /** Конец значения без хвостового комментария и перевода строки. */
  valueEnd: number;
  /** Конец узла. */
  nodeEnd: number;
  /** Диапазон ключа (только для членов объекта). */
  keyStart?: number;
  keyEnd?: number;
}

/** Служебная информация об узле. */
export interface NodeMeta {
  alias?: string;
  anchor?: string;
  tag?: string;
  flow?: boolean;
  commentBefore?: string;
  comment?: string;
  merge?: boolean;
}

/** Узел документа; он же строка таблицы. */
export interface DocNode {
  /** Идентификатор: сериализованный путь, для повторяющихся ключей — с порядковым номером. */
  id: string;
  /** Сериализованный путь без учёта повторяющихся ключей. */
  pathKey: string;
  parent: DocNode | null;
  /** Путь узла от корня; вычисляется по родителю. */
  getPath(): NodePath;
  depth: number;
  /** Ключ для члена объекта, иначе null. */
  key: string | null;
  /** Позиция среди детей родителя (для массива — индекс элемента). */
  index: number | null;
  kind: NodeKind;
  valueType: ValueType;
  /** Значение для kind === 'value'. */
  value: ScalarValue;
  range: SourceRange;
  children: DocNode[];
  meta: NodeMeta;
  /** Узел нельзя править: алиас, ключ слияния, нескалярный ключ. */
  readonly: boolean;
  /** Развёрнут ли узел сейчас (актуально для строк из getRows()). */
  expanded: boolean;
}

/** Сообщение парсера или валидатора. Строки и колонки — с единицы. */
export interface Diagnostic {
  severity: Severity;
  message: string;
  line: number;
  column: number;
  offset: number;
  length: number;
}

/** Результат разбора текста. */
export interface ParsedDoc {
  format: DocFormat;
  root: DocNode | null;
  /** Все узлы документа по id. */
  index: Map<string, DocNode>;
  diagnostics: Diagnostic[];
  /** Нет синтаксических ошибок уровня error. */
  valid: boolean;
  eol: string;
  indentUnit: string;
  /** Время разбора в миллисекундах. */
  parseMs: number;
}

/** Значение, которое записывается в документ при правке. */
export type EditValue =
  | { kind: 'value'; valueType: ScalarType; value: ScalarValue }
  | { kind: 'object' }
  | { kind: 'array' };

/** Положение курсора: строка и колонка с единицы. */
export interface TextPosition {
  line: number;
  column: number;
}
