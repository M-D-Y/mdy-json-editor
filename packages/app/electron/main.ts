// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, shell } from 'electron';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { extensionFor, FILE_FILTERS, formatFromPath, readDocument, writeDocument, type DocFormat } from './files';
import { buildMenuTemplate, type MenuCommand, type MenuTheme } from './menu';
import { readSettings, writeSettings, type AppSettings, type AppTheme } from './settings';

let mainWindow: BrowserWindow | null = null;
/** Есть ли в окне несохранённые изменения (renderer сообщает при изменении). */
let dirty = false;
/** Текущая тема приложения: её пункт отмечен в меню View → Theme. */
let currentTheme: MenuTheme = 'light';
/** Текущий язык интерфейса (меню и нативные диалоги). */
let currentLanguage: 'ru' | 'en' = 'ru';

function mainT(key: string, fallback: string): string {
  try {
    const fs = require('node:fs') as typeof import('node:fs');
    const pathMod = require('node:path') as typeof import('node:path');
    const candidates = [pathMod.join(__dirname, '..', '..', 'locales', `${currentLanguage}.json`), pathMod.join(__dirname, 'locales', `${currentLanguage}.json`), pathMod.join((process as unknown as { resourcesPath?: string }).resourcesPath ?? '', 'locales', `${currentLanguage}.json`), pathMod.join(process.cwd(), 'packages', 'ui', 'locales', `${currentLanguage}.json`)];
    for (const candidate of candidates) {
      const dict = JSON.parse(fs.readFileSync(candidate, 'utf8')) as Record<string, string>;
      if (typeof dict[key] === 'string') return dict[key];
    }
  } catch {
    // fallback
  }
  return fallback;
}

function mainTr(key: string, fallback: string, vars?: Record<string, string | number>): string {
  let value = mainT(key, fallback);
  if (vars) for (const [name, v] of Object.entries(vars)) value = value.split(`{${name}}`).join(String(v));
  return value;
}
/** Окно уже спрашивает о закрытии — повторный запрос не нужен. */
let closing = false;

function send(command: MenuCommand): void {
  mainWindow?.webContents.send('menu:command', command);
}

function buildMenu(): void {
  const template = buildMenuTemplate({
    send,
    about: () => {
      void dialog.showMessageBox(mainWindow ?? undefined!, {
        type: 'info',
        title: mainTr('app.menu.about', 'About MDY JSON Editor'),
        message: mainTr('app.about.message', 'MDY JSON Editor'),
        detail: mainTr('app.about.detail', `Version ${app.getVersion()}\nA table editor for JSON, JSON Schema and OpenAPI in YAML.\n\nLicensed under the Apache License, Version 2.0.`, { version: app.getVersion() }),
        buttons: [mainTr('common.ok', 'OK')],
      });
    },
    quit: () => app.quit(),
    reload: () => mainWindow?.webContents.reload(),
    devTools: () => mainWindow?.webContents.toggleDevTools(),
    theme: currentTheme,
    language: currentLanguage,
    isMac: process.platform === 'darwin',
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

/**
 * Цвета встроенного заголовка окна (titleBarOverlay) под тему.
 * Windows: системные кнопки остаются, фон и иконки перекрашиваются;
 * белая полоса стандартного заголовка исчезает.
 */
const OVERLAY_COLORS = {
  light: { color: '#ffffff', symbolColor: '#1f2328' },
  dark: { color: '#161b22', symbolColor: '#e6edf3' },
} as const;

/** Применяет цвета встроенного заголовка к текущей теме (Windows/Linux). */
function applyTitleBarOverlay(theme: Exclude<MenuTheme, 'system'> | 'dark' | 'light'): void {
  if (process.platform === 'darwin' || !mainWindow) return;
  const colors = theme === 'dark' ? OVERLAY_COLORS.dark : OVERLAY_COLORS.light;
  try {
    mainWindow.setTitleBarOverlay(colors);
  } catch {
    // Не все платформы поддерживают overlay: остаётся стандартный заголовок.
  }
}

/** Смена темы: запоминаем, перестраиваем меню и сообщаем окну. */
function setTheme(theme: AppTheme): void {
  currentTheme = theme;
  buildMenu();
  if (theme !== 'system') applyTitleBarOverlay(theme);
  send(`view:theme${theme === 'light' ? 'Light' : theme === 'dark' ? 'Dark' : 'System'}` as MenuCommand);
}

function createWindow(): void {
  // Встроенный заголовок: системные кнопки остаются, фон следует теме окна.
  // frame остаётся стандартным; на Windows overlay красит полосу заголовка.
  const useOverlay = process.platform !== 'darwin';
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    ...(useOverlay
      ? {
          titleBarStyle: 'hidden' as const,
          titleBarOverlay: {
            color: currentTheme === 'dark' ? OVERLAY_COLORS.dark.color : OVERLAY_COLORS.light.color,
            symbolColor: currentTheme === 'dark' ? OVERLAY_COLORS.dark.symbolColor : OVERLAY_COLORS.light.symbolColor,
            height: 36,
          },
        }
      : {}),
    // Иконка окна: в разработке — из build/, в собранном приложении — из resources.
    // На Windows — ICO (рекомендация Electron для корректной иконки окна и панели задач).
    icon: app.isPackaged
      ? path.join(process.resourcesPath, process.platform === 'win32' ? 'icon.ico' : 'icon.png')
      : path.join(__dirname, '../build', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (process.env.APP_DEV_SERVER_URL) {
    void mainWindow.loadURL(process.env.APP_DEV_SERVER_URL);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  // Закрытие с несохранёнными изменениями: спрашиваем у renderer, сохранять ли.
  mainWindow.on('close', event => {
    if (!dirty || closing) return;
    event.preventDefault();
    closing = true;
    void confirmClose()
      .then(ok => {
        closing = false;
        if (ok) {
          dirty = false;
          mainWindow?.close();
        }
      })
      .catch(() => {
        closing = false;
      });
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Внешние ссылки — в системном браузере.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });
}

/**
 * Спрашивает «Сохранить / Не сохранять / Отмена».
 * Возвращает true, если окно можно закрыть (сохранено или отказались сохранять).
 */
async function confirmClose(): Promise<boolean> {
  if (!mainWindow) return true;
  const { response } = await dialog.showMessageBox(mainWindow, {
    type: 'warning',
    buttons: [mainTr('app.unsaved.save', 'Save'), mainTr('app.unsaved.dontSave', "Don't Save"), mainTr('app.unsaved.cancel', 'Cancel')],
    defaultId: 0,
    cancelId: 2,
    title: mainTr('app.unsaved.title', 'Unsaved changes'),
    message: mainTr('app.unsaved.message', 'The document has unsaved changes.'),
    detail: mainTr('app.unsaved.detail', 'Do you want to save them before closing?'),
  });
  if (response === 2) return false;
  if (response === 1) {
    dirty = false;
    return true;
  }
  // Сохранить: renderer записывает файл и сообщает результат.
  const saved = await new Promise<boolean>(resolve => {
    const listener = (_event: unknown, ok: boolean) => {
      ipcMain.removeListener('file:save-result', listener);
      resolve(ok);
    };
    ipcMain.once('file:save-result', listener);
    mainWindow?.webContents.send('menu:command', 'file:save');
  });
  if (saved) dirty = false;
  return saved;
}

function registerIpc(): void {
  ipcMain.handle('file:open', async () => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: mainTr('app.dialog.openDocument', 'Open document'),
      properties: ['openFile'],
      filters: FILE_FILTERS,
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const doc = await readDocument(result.filePaths[0]);
    return { ...doc, format: formatFromPath(doc.path) };
  });

  ipcMain.handle('file:read', async (_event, filePath: string) => {
    const doc = await readDocument(filePath);
    return { ...doc, format: formatFromPath(doc.path) };
  });

  ipcMain.handle('file:save', async (_event, filePath: string, text: string) => writeDocument(filePath, text));

  // Эталонные документы из test-data: открываются из меню File → Open sample.
  ipcMain.handle('file:sample', async (_event, name: string) => {
    const safe = name === 'test-JSON.json' || name === 'test-SCHEMA.json' ? name : null;
    if (!safe) return null;
    // В разработке test-data лежит в корне репозитория (от packages/app/dist-electron — три уровня вверх),
    // в собранном приложении — рядом с ресурсами.
    const candidates = [
      path.join(app.getAppPath(), '..', '..', '..', 'test-data', safe),
      path.join(app.getAppPath(), '..', '..', 'test-data', safe),
      path.join(app.getAppPath(), 'test-data', safe),
      path.join(process.resourcesPath ?? '', 'test-data', safe),
    ];
    for (const candidate of candidates) {
      if (existsSync(candidate)) {
        const doc = await readDocument(candidate);
        return { ...doc, format: formatFromPath(doc.path) };
      }
    }
    return null;
  });

  ipcMain.handle('file:saveAs', async (_event, text: string, suggestedName: string, format: DocFormat) => {
    if (!mainWindow) return null;
    const ext = extensionFor(format);
    const name = suggestedName.endsWith(ext) ? suggestedName : `${suggestedName.replace(/\.[^.]+$/, '')}${ext}`;
    const result = await dialog.showSaveDialog(mainWindow, {
      title: mainTr('app.dialog.saveAs', 'Save document as'),
      defaultPath: name,
      filters: FILE_FILTERS,
    });
    if (result.canceled || !result.filePath) return null;
    return writeDocument(result.filePath, text);
  });

  ipcMain.handle('settings:read', () => readSettings(app.getPath('userData')));
  ipcMain.handle('diagram:saveSvg', async (_event, svg: string, suggestedName: string) => {
    if (!mainWindow) return null;
    const name = suggestedName.endsWith('.svg') ? suggestedName : `${suggestedName.replace(/\.[^.]+$/, '')}.svg`;
    const result = await dialog.showSaveDialog(mainWindow, {
      title: mainTr('app.dialog.saveSvg', 'Save diagram as SVG'),
      defaultPath: name,
      filters: [{ name: mainTr('app.dialog.svgFilter', 'SVG image'), extensions: ['svg'] }]
    });
    if (result.canceled || !result.filePath) return null;
    return writeDocument(result.filePath, svg);
  });
  ipcMain.handle('settings:write', (_event, settings: Partial<AppSettings>) => {
    const saved = writeSettings(app.getPath('userData'), settings);
    // Тема могла смениться из диалога настроек — обновляем отметку в меню.
    if (saved.theme !== currentTheme) {
      currentTheme = saved.theme;
      buildMenu();
    }
    if (saved.language && saved.language !== currentLanguage) {
      currentLanguage = saved.language;
      buildMenu();
    }
    return saved;
  });

  ipcMain.on('app:dirty', (_event, value: boolean) => {
    dirty = Boolean(value);
    mainWindow?.setTitle(value ? '• MDY JSON Editor' : 'MDY JSON Editor');
  });

  ipcMain.handle('app:confirmClose', async () => {
    const ok = await confirmClose();
    if (ok) {
      dirty = false;
      mainWindow?.close();
    }
    return ok;
  });
}

app.on('ready', () => {
  registerIpc();
  // Тема из настроек: её пункт отмечен в меню с первого кадра.
  currentTheme = readSettings(app.getPath('userData')).theme;
  currentLanguage = readSettings(app.getPath('userData')).language ?? 'ru';
  buildMenu();
  createWindow();
  // Системная тема «System» и её смена: overlay следует системной схеме.
  if (currentTheme === 'system') applyTitleBarOverlay(nativeTheme.shouldUseDarkColors ? 'dark' : 'light');
  nativeTheme?.on('updated', () => {
    if (currentTheme === 'system') applyTitleBarOverlay(nativeTheme.shouldUseDarkColors ? 'dark' : 'light');
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
