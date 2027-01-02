// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { describe, expect, it } from '@jest/globals';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { extensionFor, formatFromPath, readDocument, writeDocument } from '../electron/files';
import { DEFAULT_SETTINGS, readSettings, settingsPath, writeSettings } from '../electron/settings';
import { buildMenuTemplate } from '../electron/menu';

describe('files', () => {
  it('detects the format from the extension', () => {
    expect(formatFromPath('a.json')).toBe('json');
    expect(formatFromPath('a.JSONC')).toBe('json');
    expect(formatFromPath('a.yaml')).toBe('yaml');
    expect(formatFromPath('a.yml')).toBe('yaml');
    expect(formatFromPath('a.txt')).toBeNull();
  });

  it('suggests an extension for the format', () => {
    expect(extensionFor('json')).toBe('.json');
    expect(extensionFor('yaml')).toBe('.yaml');
  });

  it('reads and writes documents as UTF-8', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'jte-files-'));
    const file = join(dir, 'doc.yaml');
    const text = 'name: "üñï😀"\n';
    const saved = await writeDocument(file, text);
    expect(saved.name).toBe('doc.yaml');
    expect(readFileSync(file, 'utf8')).toBe(text);
    const read = await readDocument(file);
    expect(read).toEqual({ path: file, name: 'doc.yaml', text });
  });
});

describe('settings', () => {
  it('returns defaults when the file is missing or broken', () => {
    const dir = mkdtempSync(join(tmpdir(), 'jte-settings-'));
    expect(readSettings(dir)).toEqual(DEFAULT_SETTINGS);
    writeFileSync(settingsPath(dir), '{ broken', 'utf8');
    expect(readSettings(dir)).toEqual(DEFAULT_SETTINGS);
  });

  it('writes and reads settings', () => {
    const dir = mkdtempSync(join(tmpdir(), 'jte-settings-'));
    const saved = writeSettings(dir, { yamlParser: 'yaml' });
    expect(saved).toEqual({ yamlParser: 'yaml', theme: 'light', language: 'ru' });
    expect(existsSync(settingsPath(dir))).toBe(true);
    expect(readSettings(dir)).toEqual({ yamlParser: 'yaml', theme: 'light', language: 'ru' });
    // Значение 'ast' сохраняется, но при чтении остаётся как есть (парсер появится позже).
    writeSettings(dir, { yamlParser: 'ast' });
    expect(readSettings(dir)).toEqual({ yamlParser: 'ast', theme: 'light', language: 'ru' });
  });

  it('keeps table density and column widths without touching other settings', () => {
    const dir = mkdtempSync(join(tmpdir(), 'jte-settings-'));
    writeSettings(dir, { yamlParser: 'yaml', theme: 'dark' });
    writeSettings(dir, { density: 'compact', columnWidths: { key: 300, value: 500, bogus: 10 } });
    expect(readSettings(dir)).toEqual({
      yamlParser: 'yaml',
      theme: 'dark',
      language: 'ru',
      density: 'compact',
      columnWidths: { key: 300, value: 500 },
    });
    // Другие настройки не затирают ширины и плотность.
    writeSettings(dir, { yamlParser: 'ast' });
    expect(readSettings(dir)).toEqual({
      yamlParser: 'ast',
      theme: 'dark',
      language: 'ru',
      density: 'compact',
      columnWidths: { key: 300, value: 500 },
    });
    // Пустой объект ширин — сброс к значениям по умолчанию.
    writeSettings(dir, { columnWidths: {} });
    expect(readSettings(dir)).toEqual({ yamlParser: 'ast', theme: 'dark', language: 'ru', density: 'compact' });
  });
});

describe('menu', () => {
  const options = {
    send: () => undefined,
    about: () => undefined,
    quit: () => undefined,
    reload: () => undefined,
    devTools: () => undefined,
    isMac: false,
  };

  it('builds File, Edit, View and Help menus with accelerators', () => {
    const template = buildMenuTemplate({ ...options, language: 'en' });
    const labels = template.map(item => item.label);
    expect(labels).toEqual(['File', 'Edit', 'View', 'Help']);
    const file = template.find(item => item.label === 'File')!.submenu as {
      label?: string;
      accelerator?: string;
      submenu?: { label?: string }[];
    }[];
    expect(file.map(item => item.label).filter(Boolean)).toEqual(['Open…', 'Open sample', 'Save', 'Save As…', 'Settings…', 'Exit']);
    // Эталонные документы из test-data открываются из подменю.
    const samples = file.find(item => item.label === 'Open sample')!.submenu as { label?: string }[];
    expect(samples.map(item => item.label)).toEqual(['test-JSON.json (test-data)', 'test-SCHEMA.json (test-data)']);
    expect(file.find(item => item.label === 'Save')!.accelerator).toBe('CmdOrCtrl+S');
    const view = template.find(item => item.label === 'View')!.submenu as {
      label?: string;
      accelerator?: string;
      submenu?: { label?: string; checked?: boolean }[];
    }[];
    expect(view.map(item => item.label).filter(Boolean)).toEqual(['Grid', 'Text', 'Split', 'Diagram', 'Theme', 'Reload', 'Developer Tools']);
    expect(view.find(item => item.label === 'Diagram')!.accelerator).toBe('CmdOrCtrl+4');
    // Тема выбирается подменю с отметкой текущего варианта.
    const themeMenu = view.find(item => item.label === 'Theme')!.submenu as { label?: string; checked?: boolean }[];
    expect(themeMenu.map(item => item.label)).toEqual(['Light', 'Dark', 'System']);
    expect(themeMenu.filter(item => item.checked).map(item => item.label)).toEqual(['Light']);
  });

  it('builds the Russian menu by default and switches with the language option', () => {
    const ruTemplate = buildMenuTemplate(options);
    expect(ruTemplate.map(item => item.label)).toEqual(['Файл', 'Правка', 'Вид', 'Справка']);
    const enTemplate = buildMenuTemplate({ ...options, language: 'en' });
    expect(enTemplate.map(item => item.label)).toEqual(['File', 'Edit', 'View', 'Help']);
  });

  it('sends menu commands through the callback', () => {
    const sent: string[] = [];
    const template = buildMenuTemplate({ ...options, language: 'en', send: command => sent.push(command) });
    const file = template.find(item => item.label === 'File')!.submenu as { label?: string; click?: () => void }[];
    file.find(item => item.label === 'Open…')!.click!();
    file.find(item => item.label === 'Settings…')!.click!();
    expect(sent).toEqual(['file:open', 'file:settings']);
  });

  it('adds the app menu on macOS', () => {
    const template = buildMenuTemplate({ ...options, isMac: true });
    expect(template[0]).toMatchObject({ role: 'appMenu' });
  });
});
