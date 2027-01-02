// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// ─── Сборка текста ошибки редактора по коду и параметрам (пакет i18n) ──────────
// Ядро возвращает EditErrorCode; словарь даёт шаблон с {key}/{direction}/{count},
// UI подставляет параметры. Сырой message (ошибки applyTextEdits и т.п.) — как есть.

import type { EditErrorCode } from '@mdy-json-editor/core/editor/editError';
import type { Messages } from './locales/index.js';

type Vars = Readonly<Record<string, string | number>>;

interface ErrorLike {
  code?: EditErrorCode;
  params?: Vars;
  message?: string;
}

const ERROR_KEY: Partial<Record<EditErrorCode, keyof Messages>> = {
  'document-syntax': 'err.documentSyntax',
  'node-not-found': 'err.nodeNotFound',
  'node-readonly': 'err.nodeReadonly',
  'root-remove': 'err.rootRemove',
  'root-move': 'err.rootMove',
  'move-unsupported': 'err.moveUnsupported',
  'move-edge': 'err.moveEdge',
  'child-set-value-root': 'err.childSetValueRoot',
  'scalar-children': 'err.scalarChildren',
  'array-items-no-key': 'err.arrayItemsNoKey',
  'key-empty': 'err.keyEmpty',
  'key-reserved-merge': 'err.keyReservedMerge',
  'key-exists': 'err.keyExists',
  'parent-not-found': 'err.parentNotFound',
  'parent-not-object': 'err.parentNotObject',
  'parent-schema-missing': 'err.parentSchemaMissing',
  'insert-position-not-found': 'err.insertPositionNotFound',
  'cannot-insert': 'err.cannotInsert',
  'edit-not-applied': 'err.editNotApplied',
  'invalid-document': 'err.invalidDocument',
  'not-number': 'err.notNumber',
  'expected-integer': 'err.expectedInteger',
  'invalid-json': 'err.invalidJson',
  'keyword-unsupported': 'err.keywordUnsupported',
  'keyword-not-string': 'err.keywordNotString',
  'keyword-not-number': 'err.keywordNotNumber',
  'keyword-not-integer': 'err.keywordNotInteger',
  'keyword-not-boolean': 'err.keywordNotBoolean',
  'keyword-not-scalar': 'err.keywordNotScalar',
  'keyword-bad-enum': 'err.keywordBadEnum',
  'multiple-of-positive': 'err.multipleOfPositive',
  'unknown-schema-type': 'err.unknownSchemaType',
  'document-empty': 'err.documentEmpty',
  'no-such-key': 'err.noSuchKey',
  'not-schema-property': 'err.notSchemaProperty',
  'not-schema-definition': 'err.notSchemaDefinition',
  'required-only-schema': 'err.requiredOnlySchema',
  'schema-annotations-only': 'err.schemaAnnotationsOnly',
  'default-scalar-only': 'err.defaultScalarOnly',
  'default-scalar-properties-only': 'err.defaultScalarPropertiesOnly',
  'schema-node-not-object': 'err.schemaNodeNotObject',
  'keyword-empty-or-spaces': 'err.keywordEmptyOrSpaces',
  'array-schema-not-object': 'err.arraySchemaNotObject',
  'items-already-defined': 'err.itemsAlreadyDefined',
  'property-add-failed': 'err.propertyAddFailed',
  'branch-add-failed': 'err.branchAddFailed',
  'no-such-composition': 'err.noSuchComposition',
  'no-such-branch': 'err.noSuchBranch',
};

function interpolate(template: string, vars?: Vars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

/** Текст ошибки: словарь по коду, для неизвестного — message или код как есть. */
export function formatEditError(
  error: ErrorLike | string,
  messages: Messages,
  t: (key: keyof Messages, vars?: Vars) => string,
): string {
  if (typeof error === 'string') return error;
  if (!error.code) return error.message ?? '';
  if (error.code === 'other') return error.message ?? '';
  const key = ERROR_KEY[error.code];
  if (!key || typeof messages[key] !== 'string') return error.message ?? error.code;
  // Формы множественного числа для move-edge (up/down) — общий ключ с параметром direction.
  const vars: Vars = { ...(error.params ?? {}) };
  if (error.code === 'move-edge') {
    const direction = String(vars.direction ?? '');
    const edgeKey = direction === 'up' ? 'err.moveEdgeUp' : 'err.moveEdgeDown';
    if (typeof messages[edgeKey] === 'string') return t(edgeKey, vars);
  }
  return t(key, vars);
}
