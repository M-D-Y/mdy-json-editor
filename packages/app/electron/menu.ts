// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// Меню приложения (§9): нативное меню в main-процессе, команды уходят в renderer.
import type { MenuItemConstructorOptions } from 'electron';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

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
  /** Язык меню: ru (по умолчанию) или en. */
  language?: 'ru' | 'en';
  isMac: boolean;
}

function loadMenuDictionary(language: 'ru' | 'en'): Record<string, string> {
  const candidates = [
    join(__dirname, '..', '..', 'locales', `${language}.json`),
    join(__dirname, 'locales', `${language}.json`),
    join((process as unknown as { resourcesPath?: string }).resourcesPath ?? '', 'locales', `${language}.json`),
    join(process.cwd(), '..', 'ui', 'locales', `${language}.json`),
    join(process.cwd(), 'packages', 'ui', 'locales', `${language}.json`),
    join(process.cwd(), 'locales', `${language}.json`),
  ];
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(readFileSync(candidate, 'utf8')) as Record<string, unknown>;
      const out: Record<string, string> = {};
      for (const [key, value] of Object.entries(parsed)) if (typeof value === 'string') out[key] = value;
      return out;
    } catch {
      // try next candidate
    }
  }
  return {};
}

/** Шаблон меню File / Edit / View / Help с акселераторами. */
export function buildMenuTemplate(options: MenuTemplateOptions): MenuItemConstructorOptions[] {
  const { send, about, quit, reload, devTools, theme = 'light', isMac, language = 'ru' } = options;
  const dict = loadMenuDictionary(language);
  const tr = (key: string, fallback: string): string => dict[key] ?? fallback;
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
      label: tr('app.menu.file', 'File'),
      submenu: [
        { label: tr('app.menu.open', 'Open…'), accelerator: 'CmdOrCtrl+O', click: command('file:open') },
        {
          label: tr('app.menu.openSample', 'Open sample'),
          submenu: [
            { label: 'test-JSON.json (test-data)', click: command('file:sampleTestJson') },
            { label: 'test-SCHEMA.json (test-data)', click: command('file:sampleTestSchema') },
          ],
        },
        { type: 'separator' },
        { label: tr('app.menu.save', 'Save'), accelerator: 'CmdOrCtrl+S', click: command('file:save') },
        { label: tr('app.menu.saveAs', 'Save As…'), accelerator: 'CmdOrCtrl+Shift+S', click: command('file:saveAs') },
        { type: 'separator' },
        { label: tr('app.menu.settings', 'Settings…'), accelerator: 'CmdOrCtrl+,', click: command('file:settings') },
        { type: 'separator' },
        { label: tr('app.menu.exit', 'Exit'), accelerator: isMac ? 'Cmd+Q' : 'Alt+F4', click: quit },
      ],
    },
    {
      label: tr('app.menu.edit', 'Edit'),
      submenu: [
        { label: tr('app.menu.undo', 'Undo'), accelerator: 'CmdOrCtrl+Z', click: command('edit:undo') },
        { label: tr('app.menu.redo', 'Redo'), accelerator: 'CmdOrCtrl+Y', click: command('edit:redo') },
        { type: 'separator' },
        { label: tr('app.menu.expandAll', 'Expand All'), accelerator: 'CmdOrCtrl+Shift+E', click: command('edit:expandAll') },
        { label: tr('app.menu.collapseAll', 'Collapse All'), accelerator: 'CmdOrCtrl+Shift+C', click: command('edit:collapseAll') },
      ],
    },
    {
      label: tr('app.menu.view', 'View'),
      submenu: [
        { label: tr('app.menu.grid', 'Grid'), accelerator: 'CmdOrCtrl+1', click: command('view:grid') },
        { label: tr('app.menu.text', 'Text'), accelerator: 'CmdOrCtrl+2', click: command('view:text') },
        { label: tr('app.menu.split', 'Split'), accelerator: 'CmdOrCtrl+3', click: command('view:split') },
        { label: tr('app.menu.diagram', 'Diagram'), accelerator: 'CmdOrCtrl+4', click: command('view:diagram') },
        { type: 'separator' },
        {
          label: tr('app.menu.theme', 'Theme'),
          submenu: [
            themeItem('light', tr('app.menu.theme.light', 'Light'), 'view:themeLight'),
            themeItem('dark', tr('app.menu.theme.dark', 'Dark'), 'view:themeDark'),
            themeItem('system', tr('app.menu.theme.system', 'System'), 'view:themeSystem'),
          ],
        },
        { type: 'separator' },
        { label: tr('app.menu.reload', 'Reload'), accelerator: 'CmdOrCtrl+R', click: reload },
        { label: tr('app.menu.devtools', 'Developer Tools'), accelerator: isMac ? 'Alt+Cmd+I' : 'Ctrl+Shift+I', click: devTools },
      ],
    },
    {
      label: tr('app.menu.help', 'Help'),
      submenu: [{ label: tr('app.menu.about', 'About MDY JSON Editor'), click: about }],
    },
  ];
}
