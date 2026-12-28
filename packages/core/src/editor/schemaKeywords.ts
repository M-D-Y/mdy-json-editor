// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// ─── Ключевые слова JSON Schema для Design View ──────────────────────────────
// Типы, версии стандарта и чтение параметров узла-схемы без DOM.

import type { DocNode, ScalarValue } from '../document/index.js';

/** Тип в инспекторе Design View. `any` означает отсутствие ключа `type`. */
export type SchemaTypeChoice = 'object' | 'array' | 'string' | 'number' | 'integer' | 'boolean' | 'null' | 'any';

/** Пункты выпадающего списка Type. */
export const SCHEMA_TYPE_OPTIONS: readonly { value: SchemaTypeChoice; label: string }[] = [
  { value: 'object', label: 'Object' },
  { value: 'array', label: 'Array' },
  { value: 'string', label: 'String' },
  { value: 'number', label: 'Numeric' },
  { value: 'integer', label: 'Integer' },
  { value: 'boolean', label: 'Boolean' },
  { value: 'null', label: 'Null' },
  { value: 'any', label: 'Any' },
];

/** Поддерживаемая версия стандарта (её проверяет ajv). */
export type SchemaVersion = 'draft-07' | '2019-09' | '2020-12';

export const SCHEMA_VERSION_OPTIONS: readonly { value: SchemaVersion; label: string; uri: string }[] = [
  { value: 'draft-07', label: 'draft-07', uri: 'http://json-schema.org/draft-07/schema#' },
  { value: '2019-09', label: '2019-09', uri: 'https://json-schema.org/draft/2019-09/schema' },
  { value: '2020-12', label: '2020-12', uri: 'https://json-schema.org/draft/2020-12/schema' },
];

/** Версия по URI `$schema`; null — URI не относится к поддерживаемым. */
export function schemaVersionOf(uri: unknown): SchemaVersion | null {
  if (typeof uri !== 'string') return null;
  if (uri.includes('draft-07')) return 'draft-07';
  if (uri.includes('2019-09')) return '2019-09';
  if (uri.includes('2020-12')) return '2020-12';
  return null;
}

/** URI `$schema` по версии. */
export function schemaVersionUri(version: SchemaVersion): string {
  return SCHEMA_VERSION_OPTIONS.find(option => option.value === version)?.uri ?? SCHEMA_VERSION_OPTIONS[0].uri;
}

/** Значение `$schema` корня документа. */
export function schemaUriOf(root: DocNode | null): string | null {
  if (!root) return null;
  const child = root.children.find(node => node.key === '$schema');
  return child && child.kind === 'value' && typeof child.value === 'string' ? child.value : null;
}

/** Версия документа по корню; null — не поддерживаемая. */
export function schemaVersionOfRoot(root: DocNode | null): SchemaVersion | null {
  return schemaVersionOf(schemaUriOf(root));
}

/** Режим дополнительных свойств/элементов. */
export type SchemaAdditionalMode = 'allowed' | 'forbidden' | 'schema';

/** Прочитанные параметры узла-схемы (для инспектора и проверки применимости). */
export interface SchemaKeywordInfo {
  declaredType: string | null;
  title: string | null;
  description: string | null;
  id: string | null;
  idKey: 'id' | '$id' | null;
  ref: string | null;
  format: string | null;
  pattern: string | null;
  minLength: number | null;
  maxLength: number | null;
  minimum: number | null;
  exclusiveMinimum: number | null;
  maximum: number | null;
  exclusiveMaximum: number | null;
  multipleOf: number | null;
  minItems: number | null;
  maxItems: number | null;
  uniqueItems: boolean;
  minProperties: number | null;
  maxProperties: number | null;
  additionalItems: SchemaAdditionalMode;
  additionalProperties: SchemaAdditionalMode;
  hasDefault: boolean;
  defaultType: 'string' | 'integer' | 'number' | 'boolean' | 'null' | null;
  defaultValue: ScalarValue | null;
  hasEnum: boolean;
  enumItems: ScalarValue[];
  hasExamples: boolean;
  examplesText: string | null;
  hasConst: boolean;
  constText: string | null;
  compositions: { allOf: number; anyOf: number; oneOf: number };
}

function scalarChild(node: DocNode, key: string): { present: boolean; value: ScalarValue } {
  const child = node.children.find(item => item.key === key);
  if (!child) return { present: false, value: null };
  return { present: true, value: child.kind === 'value' ? child.value : null };
}

function numberOf(node: DocNode, key: string): number | null {
  const { value } = scalarChild(node, key);
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function stringOf(node: DocNode, key: string): string | null {
  const { value } = scalarChild(node, key);
  return typeof value === 'string' ? value : null;
}

function additionalMode(node: DocNode, key: string): SchemaAdditionalMode {
  const child = node.children.find(item => item.key === key);
  if (!child) return 'allowed';
  if (child.kind === 'object') return 'schema';
  if (child.kind === 'value' && child.value === false) return 'forbidden';
  return 'allowed';
}

/** Значение DocNode как обычные данные JSON (для examples/const). */
export function plainValueOf(node: DocNode): unknown {
  if (node.kind === 'value') return node.value;
  if (node.kind === 'array') return node.children.map(plainValueOf);
  const out: Record<string, unknown> = {};
  for (const child of node.children) if (child.key !== null) out[child.key] = plainValueOf(child);
  return out;
}

/** Читает параметры узла-схемы. */
export function readSchemaKeywords(node: DocNode): SchemaKeywordInfo {
  const declaredType = stringOf(node, 'type');
  const idKey: 'id' | '$id' | null = node.children.some(child => child.key === '$id')
    ? '$id'
    : node.children.some(child => child.key === 'id')
      ? 'id'
      : null;
  const id = idKey ? stringOf(node, idKey) : null;
  const defaultInfo = scalarChild(node, 'default');
  const defaultType: SchemaKeywordInfo['defaultType'] =
    declaredType === 'string' || declaredType === 'integer' || declaredType === 'number' || declaredType === 'boolean' || declaredType === 'null'
      ? declaredType
      : null;
  const enumChild = node.children.find(child => child.key === 'enum');
  let enumItems: ScalarValue[] = [];
  if (enumChild) {
    if (enumChild.kind === 'array') enumItems = enumChild.children.filter(child => child.kind === 'value').map(child => child.value);
    else if (enumChild.kind === 'value') enumItems = [enumChild.value];
  }
  const examplesChild = node.children.find(child => child.key === 'examples');
  const examplesText = examplesChild ? JSON.stringify(plainValueOf(examplesChild)) : null;
  const constChild = node.children.find(child => child.key === 'const');
  const constText = constChild ? JSON.stringify(plainValueOf(constChild)) : null;
  const compositionCount = (key: 'allOf' | 'anyOf' | 'oneOf'): number => {
    const child = node.children.find(item => item.key === key);
    return child && child.kind === 'array' ? child.children.length : 0;
  };
  return {
    declaredType,
    title: stringOf(node, 'title'),
    description: stringOf(node, 'description'),
    id,
    idKey,
    ref: stringOf(node, '$ref'),
    format: stringOf(node, 'format'),
    pattern: stringOf(node, 'pattern'),
    minLength: numberOf(node, 'minLength'),
    maxLength: numberOf(node, 'maxLength'),
    minimum: numberOf(node, 'minimum'),
    exclusiveMinimum: numberOf(node, 'exclusiveMinimum'),
    maximum: numberOf(node, 'maximum'),
    exclusiveMaximum: numberOf(node, 'exclusiveMaximum'),
    multipleOf: numberOf(node, 'multipleOf'),
    minItems: numberOf(node, 'minItems'),
    maxItems: numberOf(node, 'maxItems'),
    uniqueItems: scalarChild(node, 'uniqueItems').value === true,
    minProperties: numberOf(node, 'minProperties'),
    maxProperties: numberOf(node, 'maxProperties'),
    additionalItems: additionalMode(node, 'additionalItems'),
    additionalProperties: additionalMode(node, 'additionalProperties'),
    hasDefault: defaultInfo.present,
    defaultType,
    defaultValue: defaultInfo.value,
    hasEnum: enumChild !== undefined,
    enumItems,
    hasExamples: examplesChild !== undefined,
    examplesText,
    hasConst: constChild !== undefined,
    constText,
    compositions: {
      allOf: compositionCount('allOf'),
      anyOf: compositionCount('anyOf'),
      oneOf: compositionCount('oneOf'),
    },
  };
}
