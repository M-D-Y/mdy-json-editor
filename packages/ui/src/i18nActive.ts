// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// ─── Текущий язык вне React (редактор ячейки, модульные ошибки) ──────────────
// React-компоненты используют контекст I18nProvider, а не-компонентные места
// (confirm в редакторе ячейки, ошибки правок) — текущий активный язык приложения.
// Значение глобальное для страницы/окна; по умолчанию русский.

import { getLocaleMessages, type LocaleCode } from './i18n.js';
import { formatEditError, type Messages, type MessageKey } from './i18n.js';

let activeLocale: LocaleCode = 'ru';
let activeMessages: Messages = getLocaleMessages('ru');

/** Приложение вызывает при смене языка, чтобы переводы вне React обновились. */
export function setActiveLocale(locale: LocaleCode): void {
  activeLocale = locale;
  activeMessages = getLocaleMessages(locale);
}

/** Текущий язык приложения. */
export function getActiveLocale(): LocaleCode {
  return activeLocale;
}

/** Перевод по ключу для текущего языка приложения. */
export function tActive(key: MessageKey, vars?: Readonly<Record<string, string | number>>): string {
  const template = activeMessages[key] ?? getLocaleMessages('ru')[key] ?? String(key);
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

/** Текст ошибки редактора для текущего языка приложения. */
export function eActive(error: Parameters<typeof formatEditError>[0]): string {
  return formatEditError(error, activeMessages, (key, vars) => tActive(key, vars));
}
