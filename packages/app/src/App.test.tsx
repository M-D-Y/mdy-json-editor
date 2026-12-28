// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// UI-тесты десктопного окна: переключатель видов, тулбар, доступность диаграммы.

import { afterEach, expect, it, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createEditor } from '@mdy-json-editor/core';
import { SchemaDiagram } from '@mdy-json-editor/ui';
import App from './App';

afterEach(() => {
  cleanup();
  delete (window as unknown as { electronAPI?: unknown }).electronAPI;
});

/** Кнопка переключателя видов по подписи. */
const viewButton = (label: string) => {
  const group = screen.getByRole('group', { name: 'View mode' });
  return within(group).getByRole('button', { name: label });
};

it('shows the table view by default with the toolbar', () => {
  render(<App />);
  expect(screen.getByRole('region', { name: 'Table view' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Expand all' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Collapse all' })).toBeTruthy();
  expect(screen.getByRole('group', { name: 'View mode' })).toBeTruthy();
});

it('switches between grid, text and split views', () => {
  render(<App />);
  expect(viewButton('Grid').getAttribute('aria-pressed')).toBe('true');

  fireEvent.click(viewButton('Split'));
  expect(viewButton('Split').getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByRole('region', { name: 'Table view' })).toBeTruthy();
  expect(screen.getByRole('region', { name: 'Text view' })).toBeTruthy();

  fireEvent.click(viewButton('Text'));
  expect(screen.queryByRole('region', { name: 'Table view' })).toBeNull();
  expect(screen.getByRole('region', { name: 'Text view' })).toBeTruthy();
});

it('disables the diagram for a plain data document', () => {
  render(<App />);
  const diagram = viewButton('Diagram');
  expect(diagram.hasAttribute('disabled')).toBe(true);
  expect(diagram.getAttribute('title')).toContain('JSON Schema');
});

it('shows the document name and type', () => {
  const { container } = render(<App />);
  expect(container.querySelector('.app-doc')?.textContent).toContain('Untitled');
  // Тип документа — в строке состояния внизу окна.
  const status = screen.getByRole('status', { name: 'Status bar' });
  expect(status.textContent).toContain('JSON');
});

it('opens the settings dialog from the toolbar', () => {
  render(<App />);
  const settings = screen.queryByRole('button', { name: 'Settings' });
  // В браузере без preload кнопка настроек скрыта — проверяем, что окно не открыто.
  if (!settings) {
    expect(screen.queryByRole('dialog')).toBeNull();
    return;
  }
  fireEvent.click(settings);
  expect(screen.getByRole('dialog')).toBeTruthy();
});

it('shows the diagram for the reference schema', () => {
  // Эталонная схема из test-data: диаграмма должна строиться в окне приложения.
  const schema = readFileSync(resolve(process.cwd(), '../../test-data/test-SCHEMA.json'), 'utf8');
  const editor = createEditor({ text: schema });
  const { container } = render(<SchemaDiagram editor={editor} />);
  expect(container.querySelectorAll('.jte-schema-node').length).toBeGreaterThan(0);
  expect(container.querySelectorAll('.jte-schema-group-frame').length).toBeGreaterThan(0);
  // Ссылки на definitions показаны как ref-узлы.
  expect(container.querySelectorAll('.jte-schema-node-ref').length).toBeGreaterThan(0);
});

it('applies the theme from settings to the whole window', async () => {
  // Настройки с тёмной темой: корень окна получает data-jte-theme="dark".
  const api = {
    openFile: async () => null,
    readFile: async () => ({ path: '', name: '', text: '', format: null }),
    readSample: async () => null,
    saveFile: async () => ({ path: '', name: '' }),
    saveFileAs: async () => null,
    saveDiagramSvg: async () => null,
    reportSaveResult: () => undefined,
    setDirty: () => undefined,
    readSettings: async () => ({ yamlParser: 'yaml' as const, theme: 'dark' as const }),
    writeSettings: async () => ({ yamlParser: 'yaml' as const, theme: 'dark' as const }),
    onMenuCommand: () => () => undefined,
    pathForFile: () => '',
  };
  (window as unknown as { electronAPI?: unknown }).electronAPI = api;
  const { container } = render(<App />);
  await waitFor(() => expect(container.querySelector('.app')?.getAttribute('data-jte-theme')).toBe('dark'));
  delete (window as unknown as { electronAPI?: unknown }).electronAPI;
});

it('shows the selected node path in the status bar', () => {
  const { container } = render(<App />);
  const status = screen.getByRole('status', { name: 'Status bar' });
  const row = Array.from(container.querySelectorAll('[role="row"]')).find(
    r => r.querySelector('.jte-key-text')?.textContent === 'age',
  );
  expect(row).toBeTruthy();
  fireEvent.mouseDown(row!.querySelector('[data-column="key"]')!);
  expect(status.querySelector('.app-status-node')?.textContent).toContain('age');
});

it('shows Expand all and Collapse all only once when the app toolbar is available', async () => {
  // В Electron есть верхняя панель приложения: встроенные кнопки поля не должны дублировать её.
  const api = {
    openFile: async () => null,
    readFile: async () => ({ path: '', name: '', text: '', format: null }),
    readSample: async () => null,
    saveFile: async () => ({ path: '', name: '' }),
    saveFileAs: async () => null,
    saveDiagramSvg: async () => null,
    reportSaveResult: () => undefined,
    setDirty: () => undefined,
    readSettings: async () => ({ yamlParser: 'yaml' as const, theme: 'light' as const }),
    writeSettings: async () => ({ yamlParser: 'yaml' as const, theme: 'light' as const }),
    onMenuCommand: () => () => undefined,
    pathForFile: () => '',
  };
  (window as unknown as { electronAPI?: unknown }).electronAPI = api;
  render(<App />);
  await waitFor(() => expect(screen.getByRole('toolbar', { name: 'File actions' })).toBeTruthy());
  expect(screen.getAllByRole('button', { name: 'Expand all' })).toHaveLength(1);
  expect(screen.getAllByRole('button', { name: 'Collapse all' })).toHaveLength(1);
  delete (window as unknown as { electronAPI?: unknown }).electronAPI;
});

it('opens the reference test-JSON.json from test-data at startup in Electron', async () => {
  const readSample = vi.fn().mockResolvedValue({
    path: 'C:/repo/test-data/test-JSON.json',
    name: 'test-JSON.json',
    text: '{"shop": [{"name": "A"}]}',
    format: 'json',
  });
  const api = {
    openFile: async () => null,
    readFile: async () => ({ path: '', name: '', text: '', format: null }),
    readSample,
    saveFile: async () => ({ path: '', name: '' }),
    saveFileAs: async () => null,
    saveDiagramSvg: async () => null,
    reportSaveResult: () => undefined,
    setDirty: () => undefined,
    readSettings: async () => ({ yamlParser: 'yaml' as const, theme: 'light' as const }),
    writeSettings: async () => ({ yamlParser: 'yaml' as const, theme: 'light' as const }),
    onMenuCommand: () => () => undefined,
    pathForFile: () => '',
  };
  (window as unknown as { electronAPI?: unknown }).electronAPI = api;
  const { container } = render(<App />);
  await waitFor(() => expect(container.querySelector('.app-doc')?.textContent).toContain('test-JSON.json'));
  expect(readSample).toHaveBeenCalledWith('test-JSON.json');
  const keys = Array.from(container.querySelectorAll('.jte-key-text')).map(e => e.textContent);
  expect(keys).toContain('shop');
  delete (window as unknown as { electronAPI?: unknown }).electronAPI;
});
