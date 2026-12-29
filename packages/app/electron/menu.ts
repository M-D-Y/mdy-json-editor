// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// Меню приложения (§9): нативное меню в main-процессе, команды уходят в renderer.
import type { MenuItemConstructorOptions } from 'electron';

/** Команды меню, которые понимает renderer. */
export type MenuCommand =
  | 'file:open'
  | 'file:sampleTestJson'
  | 'file:sampleTestSchema'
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
  | 'view:diagram'
  | 'view:themeLight'
  | 'view:themeDark'
  | 'view:themeSystem'
  | 'help:about';

/** Тема приложения — для отметки текущего пункта в меню. */
export type MenuTheme = 'light' | 'dark' | 'system';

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
  /** Текущая тема: её пункт в меню отмечен. */
  theme?: MenuTheme;
  isMac: boolean;
}

/** Шаблон меню File / Edit / View / Help с акселераторами. */
export function buildMenuTemplate(options: MenuTemplateOptions): MenuItemConstructorOptions[] {
  const { send, about, quit, reload, devTools, theme = 'light', isMac } = options;
  const command = (id: MenuCommand) => () => send(id);
  const themeItem = (value: MenuTheme, label: string, id: MenuCommand) => ({
    label,
    type: 'radio' as const,
    checked: theme === value,
    click: command(id),
  });
  return [
    ...(isMac ? [{ role: 'appMenu' as const }] : []),
    {
      label: 'File',
      submenu: [
        { label: 'Open…', accelerator: 'CmdOrCtrl+O', click: command('file:open') },
        {
          label: 'Open sample',
          submenu: [
            { label: 'test-JSON.json (test-data)', click: command('file:sampleTestJson') },
            { label: 'test-SCHEMA.json (test-data)', click: command('file:sampleTestSchema') },
          ],
        },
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
        { label: 'Diagram', accelerator: 'CmdOrCtrl+4', click: command('view:diagram') },
        { type: 'separator' },
        {
          label: 'Theme',
          submenu: [
            themeItem('light', 'Light', 'view:themeLight'),
            themeItem('dark', 'Dark', 'view:themeDark'),
            themeItem('system', 'System', 'view:themeSystem'),
          ],
        },
        { type: 'separator' },
        { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: reload },
        { label: 'Developer Tools', accelerator: isMac ? 'Alt+Cmd+I' : 'Ctrl+Shift+I', click: devTools },
      ],
    },
    {
      label: 'Help',
      submenu: [{ label: 'About MDY JSON Editor', click: about }],
    },
  ];
}
