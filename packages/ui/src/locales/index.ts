// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// ─── Словари интерфейса: список и помощь для подписей языков ───────────────────

import { en } from './en.js';
import { ru, type MessageKey, type Messages } from './ru.js';

export { ru, en };
export type { MessageKey, Messages };

/** Русский словарь — источник ключей и запасных значений для остальных языков. */
export const DEFAULT_MESSAGES: Messages = ru;

/** Описание языка для селектора настроек: код и подпись на самом языке. */
export interface LocaleInfo {
  code: string;
  label: string;
}

/** Известные встроенные языки (порядок: русский по умолчанию, английский). */
export const BUILTIN_LOCALES: readonly LocaleInfo[] = [
  { code: 'ru', label: 'Русский' },
  { code: 'en', label: 'English' },
];

/** Подпись языка по коду: для встроенных — на самом языке, для остальных — код. */
export function describeLocale(code: string): string {
  return BUILTIN_LOCALES.find(locale => locale.code === code)?.label ?? code;
}
