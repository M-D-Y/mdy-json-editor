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

import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createFileProvider, suggestedName, type ElectronApi } from './fileProvider';
import { SettingsDialog } from './SettingsDialog';

const doc = { path: 'C:\\docs\\a.yaml', name: 'a.yaml', text: 'a: 1\n', format: 'yaml' as const };

function fakeApi(overrides: Partial<ElectronApi> = {}): ElectronApi {
  return {
    openFile: vi.fn(async () => doc),
    readFile: vi.fn(async () => doc),
    saveFile: vi.fn(async (path: string) => ({ path, name: 'a.yaml' })),
    saveFileAs: vi.fn(async () => ({ path: 'C:\\docs\\b.yaml', name: 'b.yaml' })),
    reportSaveResult: vi.fn(),
    setDirty: vi.fn(),
    readSettings: vi.fn(async () => ({ yamlParser: 'yaml' as const })),
    writeSettings: vi.fn(async () => ({ yamlParser: 'yaml' as const })),
    onMenuCommand: vi.fn(() => () => undefined),
    pathForFile: vi.fn(() => 'C:\\docs\\a.yaml'),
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
  const unsubscribe = vi.fn();
  const listener = vi.fn();
  const api = fakeApi({ onMenuCommand: vi.fn(() => unsubscribe) });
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
  const onSave = vi.fn();
  const onClose = vi.fn();
  render(<SettingsDialog open value="yaml" onSave={onSave} onClose={onClose} />);
  const dialog = screen.getByRole('dialog', { name: 'Settings' });
  const radios = Array.from(dialog.querySelectorAll('input[type="radio"]')) as HTMLInputElement[];
  expect(radios.map(r => r.value)).toEqual(['yaml', 'ast']);
  expect(radios[0].checked).toBe(true);
  expect(radios[1].disabled).toBe(true);
  expect(dialog.textContent).toContain('not available in this version');
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(onSave).toHaveBeenCalledWith('yaml');
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(onClose).toHaveBeenCalled();
});
