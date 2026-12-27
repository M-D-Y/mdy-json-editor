// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// Настройки приложения: JSON-файл в каталоге данных пользователя (§9).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** YAML-парсер. В MVP работает только 'yaml'; 'ast' заложен на после MVP (§4.4). */
export type YamlParser = 'yaml' | 'ast';

export interface AppSettings {
  yamlParser: YamlParser;
}

export const DEFAULT_SETTINGS: AppSettings = { yamlParser: 'yaml' };

/** Путь к файлу настроек в каталоге данных пользователя. */
export function settingsPath(userDataDir: string): string {
  return join(userDataDir, 'settings.json');
}

/** Читает настройки; при отсутствии или повреждении файла — значения по умолчанию. */
export function readSettings(userDataDir: string): AppSettings {
  try {
    const raw = JSON.parse(readFileSync(settingsPath(userDataDir), 'utf8')) as Partial<AppSettings>;
    // Второй парсер не реализован: любое значение, кроме 'ast', приводится к 'yaml'.
    return { yamlParser: raw.yamlParser === 'ast' ? 'ast' : 'yaml' };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/** Записывает настройки; возвращает сохранённые значения. */
export function writeSettings(userDataDir: string, settings: Partial<AppSettings>): AppSettings {
  const next: AppSettings = {
    ...readSettings(userDataDir),
    ...(settings.yamlParser ? { yamlParser: settings.yamlParser } : {}),
  };
  mkdirSync(dirname(settingsPath(userDataDir)), { recursive: true });
  writeFileSync(settingsPath(userDataDir), JSON.stringify(next, null, 2), 'utf8');
  return next;
}
