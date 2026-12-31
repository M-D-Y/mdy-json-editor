// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { expect, it, vi } from '@jest/globals';
import { fireEvent, render, screen } from './test-rtl.js';
import { createFileProvider, suggestedName, type ElectronApi } from './fileProvider';
import { SettingsDialog } from './SettingsDialog';

const doc = { path: 'C:\\docs\\a.yaml', name: 'a.yaml', text: 'a: 1\n', format: 'yaml' as const };

function fakeApi(overrides: Partial<ElectronApi> = {}): ElectronApi {
  return {
    openFile: jest.fn(async () => doc),
    readFile: jest.fn(async () => doc),
    readSample: jest.fn(async () => doc),
    saveFile: jest.fn(async (path: string) => ({ path, name: 'a.yaml' })),
    saveFileAs: jest.fn(async () => ({ path: 'C:\\docs\\b.yaml', name: 'b.yaml' })),
    saveDiagramSvg: jest.fn(async () => ({ path: 'C:\\docs\\a-diagram.svg', name: 'a-diagram.svg' })),
    reportSaveResult: jest.fn(),
    setDirty: jest.fn(),
    readSettings: jest.fn(async () => ({ yamlParser: 'yaml' as const, theme: 'light' as const })),
    writeSettings: jest.fn(async () => ({ yamlParser: 'yaml' as const, theme: 'light' as const })),
    onMenuCommand: jest.fn(() => () => undefined),
    pathForFile: jest.fn(() => 'C:\\docs\\a.yaml'),
    ...overrides,
  };
}

it('uses the preload API when it is available', async () => {
  const api = fakeApi();
  const provider = createFileProvider(api);
  expect(provider.available).toBe(true);
  await expect(provider.open()).resolves.toEqual(doc);
  await provider.save('C:\\docs\\a.yaml', 'a: 2\n');
  expect(api.saveFile).toHaveBeenCalledWith('C:\\docs\\a.yaml', 'a: 2\n');
  await provider.saveAs('a: 3\n', 'a.yaml', 'yaml');
  expect(api.saveFileAs).toHaveBeenCalledWith('a: 3\n', 'a.yaml', 'yaml');
  provider.setDirty(true);
  expect(api.setDirty).toHaveBeenCalledWith(true);
  provider.reportSaveResult(true);
  expect(api.reportSaveResult).toHaveBeenCalledWith(true);
  expect(provider.pathForFile(new File([''], 'a.yaml'))).toBe('C:\\docs\\a.yaml');
});

it('falls back to a stub without file operations in the browser', async () => {
  const provider = createFileProvider(undefined);
  expect(provider.available).toBe(false);
  await expect(provider.open()).resolves.toBeNull();
  await expect(provider.saveAs('x', 'a.json', 'json')).resolves.toBeNull();
  await expect(provider.read('a.json')).rejects.toThrow(/desktop application/);
  expect(provider.pathForFile(new File([''], 'a.json'))).toBeNull();
});

it('subscribes to menu commands and unsubscribes', () => {
  const unsubscribe = jest.fn();
  const listener = jest.fn();
  const api = fakeApi({ onMenuCommand: jest.fn(() => unsubscribe) });
  const provider = createFileProvider(api);
  const off = provider.onMenuCommand(listener);
  expect(api.onMenuCommand).toHaveBeenCalledWith(listener);
  off();
  expect(unsubscribe).toHaveBeenCalled();
});

it('suggests a file name by format', () => {
  expect(suggestedName(null, 'yaml')).toBe('document.yaml');
  expect(suggestedName(null, 'json')).toBe('document.json');
  expect(suggestedName('config.yaml', 'json')).toBe('config.yaml');
});

it('settings dialog disables the fast parser and saves the choice', () => {
  const onSave = jest.fn();
  const onClose = jest.fn();
  render(<SettingsDialog open value="yaml" theme="light" language="en" onSave={onSave} onClose={onClose} />);
  const dialog = screen.getByRole('dialog', { name: 'Application settings' });
  // Сначала группа темы, затем парсер.
  const themeRadios = Array.from(dialog.querySelectorAll('input[name="app-theme"]')) as HTMLInputElement[];
  expect(themeRadios.map(r => r.value)).toEqual(['light', 'dark', 'system']);
  expect(themeRadios[0].checked).toBe(true);
  const radios = Array.from(dialog.querySelectorAll('input[name="yaml-parser"]')) as HTMLInputElement[];
  expect(radios.map(r => r.value)).toEqual(['yaml', 'ast']);
  expect(radios[0].checked).toBe(true);
  expect(radios[1].disabled).toBe(true);
  expect(dialog.textContent).toContain('not available in this version');
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(onSave).toHaveBeenCalledWith('yaml', 'light', 'en');
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(onClose).toHaveBeenCalled();
});
