// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import type { DocNode, EditValue, ScalarType, ScalarValue, ValueType } from '@mdy-json-editor/core/document/types';
import type { EditResult } from '@mdy-json-editor/core/editor/editor';

export type ParseResult = { ok: true; value: ScalarValue } | { ok: false; code: 'not-number' | 'expected-integer' };

/** Текст редактора значения → значение заявленного типа. */
export function parseScalar(text: string, type: ScalarType): ParseResult {
  switch (type) {
    case 'string':
      return { ok: true, value: text };
    case 'integer':
    case 'number': {
      const n = Number(text.trim());
      if (text.trim() === '' || !Number.isFinite(n)) return { ok: false, code: 'not-number' };
      if (type === 'integer' && !Number.isInteger(n)) return { ok: false, code: 'expected-integer' };
      return { ok: true, value: n };
    }
    case 'boolean':
      return { ok: true, value: text.trim() === 'true' };
    case 'null':
      return { ok: true, value: null };
  }
}

/** Значение по умолчанию для типа, назначаемого узлу. */
export function defaultOf(type: ValueType): EditValue {
  switch (type) {
    case 'object':
      return { kind: 'object' };
    case 'array':
      return { kind: 'array' };
    case 'string':
      return { kind: 'value', valueType: 'string', value: '' };
    case 'integer':
    case 'number':
      return { kind: 'value', valueType: type, value: 0 };
    case 'boolean':
      return { kind: 'value', valueType: 'boolean', value: false };
    case 'null':
      return { kind: 'value', valueType: 'null', value: null };
  }
}

/** Скаляр другого скалярного типа: максимально близкое значение, иначе значение по умолчанию. */
export function convertScalar(value: ScalarValue, type: ScalarType): ScalarValue {
  switch (type) {
    case 'string':
      return value === null || value === undefined ? '' : String(value);
    case 'integer':
    case 'number': {
      const n = typeof value === 'number' ? value : Number(String(value ?? '').trim());
      const finite = Number.isFinite(n) ? n : 0;
      return type === 'integer' ? Math.trunc(finite) : finite;
    }
    case 'boolean':
      return value === true || value === 'true';
    case 'null':
      return null;
  }
}

/** Первое свободное имя поля с заданным началом. */
export function uniqueKey(node: DocNode | undefined, base: string): string {
  const keys = new Set(node?.children.map(c => c.key));
  if (!keys.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}${n}`;
    if (!keys.has(candidate)) return candidate;
  }
}

/** Применяет результат правки; при ошибке сообщает её. */
export function applyEdit(result: EditResult<unknown>, onError?: (message: string) => void): boolean {
  if (result.ok) return true;
  onError?.(result.code);
  return false;
}

/** Значение, которым узел заменяется при назначении типа. */
export function valueForType(node: DocNode, type: ValueType): EditValue {
  if (node.kind === 'value' && type !== 'object' && type !== 'array') {
    return { kind: 'value', valueType: type, value: convertScalar(node.value, type) };
  }
  return defaultOf(type);
}
