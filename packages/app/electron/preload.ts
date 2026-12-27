// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import { contextBridge, ipcRenderer, webUtils } from 'electron';

/** API окна: файлы, настройки, команды меню. Доступно как window.electronAPI. */
const api = {
  /** Диалог открытия файла; null — отмена. */
  openFile: () => ipcRenderer.invoke('file:open'),
  /** Чтение файла по пути (перетаскивание). */
  readFile: (filePath: string) => ipcRenderer.invoke('file:read', filePath),
  /** Запись в существующий файл. */
  saveFile: (filePath: string, text: string) => ipcRenderer.invoke('file:save', filePath, text),
  /** Диалог «Сохранить как»; null — отмена. */
  saveFileAs: (text: string, suggestedName: string, format: 'json' | 'yaml') =>
    ipcRenderer.invoke('file:saveAs', text, suggestedName, format),
  /** Результат сохранения для запроса при закрытии окна. */
  reportSaveResult: (ok: boolean) => ipcRenderer.send('file:save-result', ok),
  /** Признак несохранённых изменений — для заголовка и запроса при закрытии. */
  setDirty: (value: boolean) => ipcRenderer.send('app:dirty', value),
  /** Чтение настроек. */
  readSettings: () => ipcRenderer.invoke('settings:read'),
  /** Запись настроек. */
  writeSettings: (settings: { yamlParser?: 'yaml' | 'ast' }) => ipcRenderer.invoke('settings:write', settings),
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
