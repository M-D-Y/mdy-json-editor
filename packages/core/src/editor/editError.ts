// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// ─── Коды ошибок операций редактора (пакет i18n) ─────────────────────────────
// Ядро возвращает машиночитаемый код и параметры вместо текста; текст собирает
// интерфейс по словарю. Сообщения парсеров и ошибки applyTextEdits остаются
// как есть (английские) до после-MVP.

/** Известные коды ошибок правок. */
export type EditErrorCode =
  | 'document-syntax'
  | 'node-not-found'
  | 'node-readonly'
  | 'root-remove'
  | 'root-move'
  | 'move-unsupported'
  | 'move-edge'
  | 'child-set-value-root'
  | 'scalar-children'
  | 'array-items-no-key'
  | 'key-empty'
  | 'key-reserved-merge'
  | 'key-exists'
  | 'parent-not-found'
  | 'parent-not-object'
  | 'parent-schema-missing'
  | 'insert-position-not-found'
  | 'cannot-insert'
  | 'edit-not-applied'
  | 'invalid-document'
  | 'not-number'
  | 'expected-integer'
  | 'invalid-json'
  | 'keyword-unsupported'
  | 'keyword-not-string'
  | 'keyword-not-number'
  | 'keyword-not-integer'
  | 'keyword-not-boolean'
  | 'keyword-not-scalar'
  | 'keyword-bad-enum'
  | 'multiple-of-positive'
  | 'unknown-schema-type'
  | 'document-empty'
  | 'no-such-key'
  | 'not-schema-property'
  | 'not-schema-definition'
  | 'required-only-schema'
  | 'schema-annotations-only'
  | 'default-scalar-only'
  | 'default-scalar-properties-only'
  | 'schema-node-not-object'
  | 'keyword-empty-or-spaces'
  | 'array-schema-not-object'
  | 'items-already-defined'
  | 'property-add-failed'
  | 'branch-add-failed'
  | 'no-such-composition'
  | 'no-such-branch'
  | 'schema-property-parent-missing'
  | 'other';

/** Ошибка операции редактирования: машиночитаемый код и параметры для словаря. */
export interface EditError {
  code: EditErrorCode;
  params?: Readonly<Record<string, string | number>>;
  /** Для кодов, которые UI переводит сам (например, 'edit-not-applied', 'other'); текст сырой. */
  message?: string;
}

/** Создаёт объект ошибки для словаря. */
export function editError(code: EditErrorCode, params?: Record<string, string | number>, message?: string): EditError {
  return message === undefined ? { code, params } : { code, params, message };
}

/**
 * Преобразует текст ядра в код. Используется для обратной совместимости:
 * старые плагины/словари могут проверять result.code и result.params.
 */
export function editErrorFromLegacy(text: string): EditError {
  const trimmed = text.trim();
  if (trimmed === '') return editError('other', undefined, text);
  return editError('other', undefined, text);
}
