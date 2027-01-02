// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// ─── i18n: словари, провайдер и хук перевода (пакет i18n) ─────────────────────
// Русский — язык по умолчанию, независимо от языка системы. Новые языки
// подключаются регистрацией словаря или пропом messages: правки компонентов не нужны.

import { createContext, createElement, useContext, useMemo, type ReactNode } from 'react';
import type { EditErrorCode } from '@mdy-json-editor/core/editor/editError';
import { DEFAULT_MESSAGES, en, ru, type Messages, type MessageKey } from './locales/index.js';
import { formatEditError } from './formatError.js';

export type { Messages, MessageKey } from './locales/index.js';
export { en, ru } from './locales/index.js';
export { formatEditError } from './formatError.js';
export { describeLocale, BUILTIN_LOCALES } from './locales/index.js';

/** Код языка: строковый, чтобы подключать новые языки без правки типов. */
export type LocaleCode = string;

const registry = new Map<LocaleCode, Messages>([
  ['ru', ru],
  ['en', en],
]);

/** Регистрирует словарь нового языка. */
export function registerLocale(code: LocaleCode, messages: Messages): void {
  registry.set(code, messages);
}

/** Возвращает словарь по коду или набор по умолчанию (русский). */
export function getLocaleMessages(code: LocaleCode): Messages {
  return registry.get(code) ?? registry.get('ru') ?? ru;
}

/** Частичный словарь (как проп messages): недостающие ключи берутся из русского. */

export interface I18nProviderProps {
  /** Код языка; по умолчанию `ru`. */
  locale?: LocaleCode;
  /** Внешний словарь для нового языка (например, `{ de }`). Недостающие ключи — из русского. */
  messages?: Readonly<Record<string, Partial<Messages>>>;
  /** Набор по умолчанию, если нет ни locale, ни messages (по умолчанию `ru`). */
  fallback?: Messages;
  children?: ReactNode;
}

interface I18nContextValue {
  locale: LocaleCode;
  messages: Messages;
  t: (key: MessageKey, vars?: Readonly<Record<string, string | number>>) => string;
  /** Сообщение об ошибке операции редактора по коду и параметрам. */
  e: (error: { code?: EditErrorCode; params?: Readonly<Record<string, string | number>>; message?: string } | string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function interpolate(template: string, vars?: Readonly<Record<string, string | number>>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

/** Провайдер языка для дерева компонентов. Компоненты без провайдера используют русский. */
export function I18nProvider({
  locale = 'ru',
  messages,
  fallback = ru,
  children,
}: I18nProviderProps): ReactNode {
  const value = useMemo<I18nContextValue>(() => {
    const fromProp = messages?.[locale];
    const fromRegistry = registry.get(locale);
    const table: Messages = { ...fallback, ...(fromProp ?? fromRegistry ?? {}) };
    const t = (key: MessageKey, vars?: Readonly<Record<string, string | number>>): string => {
      const own = table[key];
      const base = DEFAULT_MESSAGES[key];
      if (typeof own === 'string') return interpolate(own, vars);
      if (typeof base === 'string') return interpolate(base, vars);
      // Отсутствующая в словаре строка: ключ как есть (не пустая подпись).
      return String(key);
    };
    const e = (error: { code?: EditErrorCode; params?: Readonly<Record<string, string | number>>; message?: string } | string): string =>
      formatEditError(error, table, t);
    return { locale, messages: table, t, e };
  }, [locale, messages, fallback]);
  return createElement(I18nContext.Provider, { value }, children);
}

/** Хук перевода: `t('key')`, `t('key', { key: 'x' })`, `e(result)`. Вне провайдера — русский. */
export function useT(): I18nContextValue {
  const value = useContext(I18nContext);
  if (value) return value;
  return fallbackContext;
}

/** Подменяет плюрализацию для строковых ключей с разными формами. */
export function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

/** Русские формы множественного числа: 1 `one`, 2–4 `few`, остальные `many`. */
export function ruPlural(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs >= 11 && abs <= 19) return interpolate(many, { count: n });
  if (last === 1) return interpolate(one, { count: n });
  if (last >= 2 && last <= 4) return interpolate(few, { count: n });
  return interpolate(many, { count: n });
}

const fallbackTable: Messages = ru;

function formatFallback(error: { code?: EditErrorCode; params?: Readonly<Record<string, string | number>>; message?: string } | string): string {
  const t = (key: MessageKey, vars?: Readonly<Record<string, string | number>>): string => {
    const value = fallbackTable[key];
    return typeof value === 'string' ? interpolate(value, vars) : String(key);
  };
  return formatEditError(error, fallbackTable, t);
}

const fallbackContext: I18nContextValue = {
  locale: 'ru',
  messages: fallbackTable,
  t: (key, vars) => {
    const value = fallbackTable[key];
    return typeof value === 'string' ? interpolate(value, vars) : String(key);
  },
  e: formatFallback,
};
