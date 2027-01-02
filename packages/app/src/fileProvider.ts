// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// Файловые операции окна: в Electron — через preload, в браузере — заглушка (§9).
import type { DocFormat } from '@mdy-json-editor/core';

export interface OpenedDocument {
  path: string;
  name: string;
  text: string;
  format: DocFormat | null;
}

export interface SavedDocument {
  path: string;
  name: string;
}

export interface FileProvider {
  /** Есть ли файловые операции (в браузере — нет). */
  readonly available: boolean;
  open(): Promise<OpenedDocument | null>;
  read(filePath: string): Promise<OpenedDocument>;
  save(filePath: string, text: string): Promise<SavedDocument>;
  saveAs(text: string, suggestedName: string, format: DocFormat): Promise<SavedDocument | null>;
  /** Сообщает main-процессу результат сохранения (для запроса при закрытии). */
  reportSaveResult(ok: boolean): void;
  /** Признак несохранённых изменений — для заголовка окна. */
  setDirty(value: boolean): void;
  /** Подписка на команды меню; возвращает функцию отписки. */
  onMenuCommand(listener: (command: string) => void): () => void;
  /** Путь файла из объекта перетаскивания. */
  pathForFile(file: File): string | null;
}

/** API, которое preload выставляет в window.electronAPI. */
export interface ElectronApi {
  openFile(): Promise<OpenedDocument | null>;
  readFile(filePath: string): Promise<OpenedDocument>;
  /** Эталонный документ из test-data по имени файла; null — не найден. */
  readSample(name: 'test-JSON.json' | 'test-SCHEMA.json'): Promise<OpenedDocument | null>;
  saveFile(filePath: string, text: string): Promise<SavedDocument>;
  saveFileAs(text: string, suggestedName: string, format: DocFormat): Promise<SavedDocument | null>;
  /** Сохранение диаграммы схемы в SVG; null — отмена. */
  saveDiagramSvg(svg: string, suggestedName: string): Promise<SavedDocument | null>;
  reportSaveResult(ok: boolean): void;
  setDirty(value: boolean): void;
  readSettings(): Promise<{
    yamlParser: 'yaml' | 'ast';
    theme: 'light' | 'dark' | 'system';
    density?: 'comfortable' | 'compact';
    columnWidths?: Record<string, number>;
    language?: 'ru' | 'en';
  }>;
  writeSettings(settings: {
    yamlParser?: 'yaml' | 'ast';
    theme?: 'light' | 'dark' | 'system';
    density?: 'comfortable' | 'compact';
    columnWidths?: Record<string, number>;
    language?: 'ru' | 'en';
  }): Promise<{
    yamlParser: 'yaml' | 'ast';
    theme: 'light' | 'dark' | 'system';
    density?: 'comfortable' | 'compact';
    columnWidths?: Record<string, number>;
    language?: 'ru' | 'en';
  }>;
  onMenuCommand(listener: (command: string) => void): () => void;
  pathForFile(file: File): string;
}

declare global {
  interface Window {
    electronAPI?: ElectronApi;
  }
}

/** Провайдер поверх preload; в браузере возвращает заглушку без файловых операций. */
export function createFileProvider(api: Window['electronAPI'] = window.electronAPI): FileProvider {
  if (!api) {
    return {
      available: false,
      open: async () => null,
      read: async () => {
        throw new Error('File operations are available only in the desktop application');
      },
      save: async () => {
        throw new Error('File operations are available only in the desktop application');
      },
      saveAs: async () => null,
      reportSaveResult: () => undefined,
      setDirty: () => undefined,
      onMenuCommand: () => () => undefined,
      pathForFile: () => null,
    };
  }
  return {
    available: true,
    open: () => api.openFile(),
    read: filePath => api.readFile(filePath),
    save: (filePath, text) => api.saveFile(filePath, text),
    saveAs: (text, suggestedName, format) => api.saveFileAs(text, suggestedName, format),
    reportSaveResult: ok => api.reportSaveResult(ok),
    setDirty: value => api.setDirty(value),
    onMenuCommand: listener => api.onMenuCommand(listener),
    pathForFile: file => {
      try {
        return api.pathForFile(file) || null;
      } catch {
        return null;
      }
    },
  };
}

/** Имя файла для «Сохранить как» по формату документа. */
export function suggestedName(currentName: string | null, format: DocFormat): string {
  if (currentName) return currentName;
  return format === 'yaml' ? 'document.yaml' : 'document.json';
}
