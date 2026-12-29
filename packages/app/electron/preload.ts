// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { contextBridge, ipcRenderer, webUtils } from 'electron';

/** API окна: файлы, настройки, команды меню. Доступно как window.electronAPI. */
const api = {
  /** Диалог открытия файла; null — отмена. */
  openFile: () => ipcRenderer.invoke('file:open'),
  /** Чтение файла по пути (перетаскивание). */
  readFile: (filePath: string) => ipcRenderer.invoke('file:read', filePath),
  /** Эталонный документ из test-data по имени файла; null — не найден. */
  readSample: (name: 'test-JSON.json' | 'test-SCHEMA.json') => ipcRenderer.invoke('file:sample', name),
  /** Запись в существующий файл. */
  saveFile: (filePath: string, text: string) => ipcRenderer.invoke('file:save', filePath, text),
  /** Диалог «Сохранить как»; null — отмена. */
  saveFileAs: (text: string, suggestedName: string, format: 'json' | 'yaml') =>
    ipcRenderer.invoke('file:saveAs', text, suggestedName, format),
  /** Сохранение диаграммы схемы в SVG; null — отмена. */
  saveDiagramSvg: (svg: string, suggestedName: string) => ipcRenderer.invoke('diagram:saveSvg', svg, suggestedName),
  /** Результат сохранения для запроса при закрытии окна. */
  reportSaveResult: (ok: boolean) => ipcRenderer.send('file:save-result', ok),
  /** Признак несохранённых изменений — для заголовка и запроса при закрытии. */
  setDirty: (value: boolean) => ipcRenderer.send('app:dirty', value),
  /** Чтение настроек. */
  readSettings: () => ipcRenderer.invoke('settings:read'),
  /** Запись настроек. */
  writeSettings: (settings: {
    yamlParser?: 'yaml' | 'ast';
    density?: 'comfortable' | 'compact';
    columnWidths?: Record<string, number>;
    language?: 'ru' | 'en';
  }) => ipcRenderer.invoke('settings:write', settings),
  /** Подписка на команды меню; возвращает функцию отписки. */
  onMenuCommand: (listener: (command: string) => void) => {
    const handler = (_event: unknown, command: string) => listener(command);
    ipcRenderer.on('menu:command', handler);
    return () => ipcRenderer.removeListener('menu:command', handler);
  },
  /** Путь файла из объекта перетаскивания. */
  pathForFile: (file: File) => webUtils.getPathForFile(file),
};

export type ElectronApi = typeof api;

contextBridge.exposeInMainWorld('electronAPI', api);
