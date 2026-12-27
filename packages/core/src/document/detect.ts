// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import type { DocFormat, DocNode, DocumentKind } from './types.js';

/** Синтаксис по тексту: документ, начинающийся с { или [, разбирается как JSON, иначе как YAML. */
export function detectFormat(text: string): DocFormat {
  return /^\s*[\[{]/.test(text) ? 'json' : 'yaml';
}

const SCHEMA_KEYWORDS = [
  'properties', 'items', 'allOf', 'anyOf', 'oneOf', '$defs', 'definitions',
  'additionalProperties', 'patternProperties', 'enum', 'const',
];

/** Тип документа по ключам корневого объекта. */
export function detectDocumentKind(root: DocNode | null): { kind: DocumentKind; version?: string } {
  if (!root || root.kind !== 'object') return { kind: root ? 'data' : 'empty' };
  const get = (key: string): DocNode | undefined => root.children.find(c => c.key === key);

  const openapi = get('openapi');
  if (openapi?.kind === 'value' && typeof openapi.value === 'string') {
    return { kind: 'openapi', version: openapi.value };
  }
  const swagger = get('swagger');
  if (swagger?.kind === 'value' && typeof swagger.value === 'string') {
    return { kind: 'openapi', version: swagger.value };
  }
  if (get('$schema')) return { kind: 'json-schema' };

  const has = (keywords: string[]): number => keywords.filter(k => get(k) !== undefined).length;
  if (get('type') && has(SCHEMA_KEYWORDS) > 0) return { kind: 'json-schema' };
  if (get('$ref') || has(SCHEMA_KEYWORDS) >= 2) return { kind: 'json-schema' };
  return { kind: 'data' };
}
