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

// Меню приложения (§9): нативное меню в main-процессе, команды уходят в renderer.
import type { MenuItemConstructorOptions } from 'electron';

/** Команды меню, которые понимает renderer. */
export type MenuCommand =
  | 'file:open'
  | 'file:save'
  | 'file:saveAs'
  | 'file:settings'
  | 'edit:undo'
  | 'edit:redo'
  | 'edit:expandAll'
  | 'edit:collapseAll'
  | 'view:grid'
  | 'view:text'
  | 'view:split'
  | 'help:about';

export interface MenuTemplateOptions {
  /** Отправить команду в окно. */
  send: (command: MenuCommand) => void;
  /** Показать «О программе». */
  about: () => void;
  /** Выход из приложения. */
  quit: () => void;
  /** Перезагрузить окно. */
  reload: () => void;
  /** Открыть инструменты разработчика. */
  devTools: () => void;
  isMac: boolean;
}

/** Шаблон меню File / Edit / View / Help с акселераторами. */
export function buildMenuTemplate(options: MenuTemplateOptions): MenuItemConstructorOptions[] {
  const { send, about, quit, reload, devTools, isMac } = options;
  const command = (id: MenuCommand) => () => send(id);
  return [
    ...(isMac ? [{ role: 'appMenu' as const }] : []),
    {
      label: 'File',
      submenu: [
        { label: 'Open…', accelerator: 'CmdOrCtrl+O', click: command('file:open') },
        { type: 'separator' },
        { label: 'Save', accelerator: 'CmdOrCtrl+S', click: command('file:save') },
        { label: 'Save As…', accelerator: 'CmdOrCtrl+Shift+S', click: command('file:saveAs') },
        { type: 'separator' },
        { label: 'Settings…', accelerator: 'CmdOrCtrl+,', click: command('file:settings') },
        { type: 'separator' },
        { label: 'Exit', accelerator: isMac ? 'Cmd+Q' : 'Alt+F4', click: quit },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { label: 'Undo', accelerator: 'CmdOrCtrl+Z', click: command('edit:undo') },
        { label: 'Redo', accelerator: 'CmdOrCtrl+Y', click: command('edit:redo') },
        { type: 'separator' },
        { label: 'Expand All', accelerator: 'CmdOrCtrl+Shift+E', click: command('edit:expandAll') },
        { label: 'Collapse All', accelerator: 'CmdOrCtrl+Shift+C', click: command('edit:collapseAll') },
      ],
    },
    {
      label: 'View',
      submenu: [
        { label: 'Grid', accelerator: 'CmdOrCtrl+1', click: command('view:grid') },
        { label: 'Text', accelerator: 'CmdOrCtrl+2', click: command('view:text') },
        { label: 'Split', accelerator: 'CmdOrCtrl+3', click: command('view:split') },
        { type: 'separator' },
        { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: reload },
        { label: 'Developer Tools', accelerator: isMac ? 'Alt+Cmd+I' : 'Ctrl+Shift+I', click: devTools },
      ],
    },
    {
      label: 'Help',
      submenu: [{ label: 'About JSON Table Editor', click: about }],
    },
  ];
}
