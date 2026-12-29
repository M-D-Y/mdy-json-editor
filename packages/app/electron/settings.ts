// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// Настройки приложения: JSON-файл в каталоге данных пользователя (§9).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** YAML-парсер. В MVP работает только 'yaml'; 'ast' заложен на после MVP (§4.4). */
export type YamlParser = 'yaml' | 'ast';

/** Тема приложения: светлая, тёмная или как в системе. */
export type AppTheme = 'light' | 'dark' | 'system';

/** Плотность строк таблицы в окне приложения. */
export type UiDensity = 'comfortable' | 'compact';

/** Язык интерфейса приложения. По умолчанию русский независимо от системы. */
export type AppLanguage = 'ru' | 'en';

/** Ширины колонок таблицы: id колонки → ширина в px. */
export type UiColumnWidths = Record<string, number>;

export interface AppSettings {
  yamlParser: YamlParser;
  theme: AppTheme;
  /** Запоминаются таблицей, чтобы не обращаться к localStorage при старте окна. */
  density?: UiDensity;
  columnWidths?: UiColumnWidths;
  language?: AppLanguage;
}

export const DEFAULT_SETTINGS: AppSettings = { yamlParser: 'yaml', theme: 'light', language: 'ru' };

/** Допустимый язык; всё остальное приводится к русскому. */
export function normalizeLanguage(value: unknown): AppLanguage {
  return value === 'en' ? 'en' : 'ru';
}

/** Допустимое значение темы; всё остальное приводится к светлой. */
export function normalizeTheme(value: unknown): AppTheme {
  return value === 'dark' || value === 'system' ? value : 'light';
}

const COLUMN_KEYS = ['key', 'type', 'value', 'required', 'format', 'enum', 'default'] as const;

function normalizeDensity(value: unknown): UiDensity | undefined {
  return value === 'compact' || value === 'comfortable' ? value : undefined;
}

function normalizeColumnWidths(value: unknown): UiColumnWidths | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const out: UiColumnWidths = {};
  for (const key of COLUMN_KEYS) {
    const width = (value as Record<string, unknown>)[key];
    if (typeof width === 'number' && Number.isFinite(width) && width > 0) out[key] = Math.round(width);
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Путь к файлу настроек в каталоге данных пользователя. */
export function settingsPath(userDataDir: string): string {
  return join(userDataDir, 'settings.json');
}

/** Читает настройки; при отсутствии или повреждении файла — значения по умолчанию. */
export function readSettings(userDataDir: string): AppSettings {
  try {
    const raw = JSON.parse(readFileSync(settingsPath(userDataDir), 'utf8')) as Partial<AppSettings>;
    const density = normalizeDensity(raw.density);
    const columnWidths = normalizeColumnWidths(raw.columnWidths);
    // Второй парсер не реализован: любое значение, кроме 'ast', приводится к 'yaml'.
    return {
      yamlParser: raw.yamlParser === 'ast' ? 'ast' : 'yaml',
      theme: normalizeTheme(raw.theme),
      language: normalizeLanguage(raw.language),
      ...(density ? { density } : {}),
      ...(columnWidths ? { columnWidths } : {}),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/** Записывает настройки; возвращает сохранённые значения. */
export function writeSettings(userDataDir: string, settings: Partial<AppSettings>): AppSettings {
  const next: AppSettings = {
    ...readSettings(userDataDir),
    ...(settings.yamlParser ? { yamlParser: settings.yamlParser } : {}),
    ...(settings.theme ? { theme: normalizeTheme(settings.theme) } : {}),
    ...(settings.language ? { language: normalizeLanguage(settings.language) } : {}),
  };
  const density = normalizeDensity(settings.density);
  if (density) next.density = density;
  if (settings.columnWidths !== undefined) {
    // Пустой объект — сброс ширин к значениям по умолчанию.
    const widths = normalizeColumnWidths(settings.columnWidths);
    if (widths) next.columnWidths = widths;
    else delete next.columnWidths;
  }
  mkdirSync(dirname(settingsPath(userDataDir)), { recursive: true });
  writeFileSync(settingsPath(userDataDir), JSON.stringify(next, null, 2), 'utf8');
  return next;
}
