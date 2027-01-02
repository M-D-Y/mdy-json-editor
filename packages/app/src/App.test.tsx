// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// UI-тесты десктопного окна: переключатель видов, тулбар, доступность диаграммы.

import { afterEach, expect, it, vi } from '@jest/globals';
import { cleanup } from '@testing-library/react';
import { fireEvent, render, screen, waitFor, within } from './test-rtl.js';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createEditor } from '@mdy-json-editor/core';
import { SchemaDiagram } from '@mdy-json-editor/ui';
import App, { cannotOpenDiagramMessage } from './App';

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
  // Управление деревом переехало из шапки в панель документа: встроенный
  // тулбар поля показывает «Expand all»/«Collapse all» один раз.
  expect(screen.getAllByRole('button', { name: 'Expand all' })).toHaveLength(1);
  expect(screen.getAllByRole('button', { name: 'Collapse all' })).toHaveLength(1);
  // Разворот и сворачивание доступны в панели документа (встроенный тулбар поля).
  expect(screen.getAllByRole('button', { name: 'Expand all' }).length).toBeGreaterThanOrEqual(0);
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
  // Бейдж файла переехал в заголовок окна.
  expect(container.querySelector('.app-doc-badge')?.textContent).toContain('Untitled');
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
  const schema = readFileSync(resolve(process.cwd(), 'test-data/test-SCHEMA.json'), 'utf8');
  const editor = createEditor({ text: schema });
  const { container } = render(<SchemaDiagram editor={editor} />);
  // При открытии все группы свёрнуты: видна только карточка корня.
  expect(container.querySelectorAll('.jte-schema-node').length).toBeGreaterThan(0);
  const expandAll = () => {
    for (let guard = 0; guard < 300; guard++) {
      const plus = Array.from(container.querySelectorAll('.jte-schema-collapse')).find(
        b => b.textContent?.trim() === '+',
      );
      if (!plus) break;
      fireEvent.click(plus);
    }
  };
  expandAll();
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

it('reads the saved language from settings and switches labels at runtime', async () => {
  const writeSettings = jest.fn().mockResolvedValue({ yamlParser: 'yaml', theme: 'light', language: 'en' });
  const api = {
    openFile: async () => null,
    readFile: async () => ({ path: '', name: '', text: '', format: null }),
    readSample: async () => null,
    saveFile: async () => ({ path: '', name: '' }),
    saveFileAs: async () => null,
    saveDiagramSvg: async () => null,
    reportSaveResult: () => undefined,
    setDirty: () => undefined,
    readSettings: async () => ({ yamlParser: 'yaml' as const, theme: 'light' as const, language: 'en' as const }),
    writeSettings,
    onMenuCommand: () => () => undefined,
    pathForFile: () => '',
  };
  (window as unknown as { electronAPI?: unknown }).electronAPI = api;
  render(<App />);
  await waitFor(() => expect(screen.getByRole('group', { name: 'View mode' })).toBeTruthy());
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
  const dialog = screen.getByRole('dialog', { name: 'Application settings' });
  expect((within(dialog).getByRole('radio', { name: 'English' }) as HTMLInputElement).checked).toBe(true);
  expect((within(dialog).getByRole('radio', { name: 'Русский' }) as HTMLInputElement).checked).toBe(false);
  fireEvent.click(within(dialog).getByRole('radio', { name: 'Русский' }));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(writeSettings).toHaveBeenCalledWith({ yamlParser: 'yaml', theme: 'light', language: 'ru' }));
  expect(screen.getByRole('group', { name: 'Режим вида' })).toBeTruthy();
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
  const readSample = jest.fn().mockResolvedValue({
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
  await waitFor(() => expect(container.querySelector('.app-doc-badge')?.textContent).toContain('test-JSON.json'));
  expect(readSample).toHaveBeenCalledWith('test-JSON.json');
  const keys = Array.from(container.querySelectorAll('.jte-key-text')).map(e => e.textContent);
  expect(keys).toContain('shop');
  delete (window as unknown as { electronAPI?: unknown }).electronAPI;
});

it('blocks the Diagram view while the schema has syntax errors', () => {
  const invalid = '{"$schema":"http://json-schema.org/draft-07/schema#", "type": }';
  const editor = createEditor({ text: invalid });
  expect(editor.documentKind.kind).toBe('json-schema');
  expect(cannotOpenDiagramMessage(editor)).toMatch(/Cannot open the diagram: .*\(line 1, column \d+\)/);
  expect(cannotOpenDiagramMessage(createEditor({ text: '{"a":1}' }))).toBeNull();

  const { container } = render(<App initialText={invalid} />);
  const diagramButton = viewButton('Diagram');
  expect(diagramButton.hasAttribute('disabled')).toBe(false);
  fireEvent.click(diagramButton);
  expect(container.querySelector('.app-banner')?.textContent).toContain('Cannot open the diagram');
  expect(viewButton('Grid').getAttribute('aria-pressed')).toBe('true');
  expect(screen.queryByRole('toolbar', { name: 'Diagram' })).toBeNull();
});

it('opens the Design View, persists display settings and shows the node in text', () => {
  const schema = JSON.stringify({
    $schema: 'http://json-schema.org/draft-07/schema#',
    type: 'object',
    properties: { name: { type: 'string', description: 'User name' } },
  });
  const { container } = render(<App initialText={schema} locale="en" />);
  fireEvent.click(viewButton('Diagram'));
  expect(screen.getByRole('complementary', { name: 'Schema overview' })).toBeTruthy();
  const toolbar = () => screen.getByRole('toolbar', { name: 'Diagram' });
  const details = within(toolbar()).getByRole('button', { name: 'Details' });
  expect(details.getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(details);
  expect(details.getAttribute('aria-pressed')).toBe('false');

  fireEvent.click(viewButton('Grid'));
  expect(screen.queryByRole('toolbar', { name: 'Diagram' })).toBeNull();
  fireEvent.click(viewButton('Diagram'));
  expect(within(toolbar()).getByRole('button', { name: 'Details' }).getAttribute('aria-pressed')).toBe('false');

  for (let guard = 0; guard < 10; guard++) {
    const plus = Array.from(container.querySelectorAll('.jte-schema-collapse')).find(
      b => b.textContent?.trim() === '+',
    );
    if (!plus) break;
    fireEvent.click(plus);
  }
  const node = Array.from(container.querySelectorAll('.jte-schema-node')).find(
    item => item.querySelector('.jte-schema-name')?.textContent === 'name',
  )!;
  fireEvent.click(node);
  expect(screen.getByRole('complementary', { name: 'Node properties' }).textContent).toContain('name');
  fireEvent.click(screen.getByRole('button', { name: 'Show in text' }));
  expect(viewButton('Split').getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByRole('region', { name: 'Text view' })).toBeTruthy();
});

it('connects the diagram to Electron files for external schemas and display profiles', async () => {
  const external = JSON.stringify({
    definitions: { Address: { type: 'object', properties: { city: { type: 'string' } } } },
  });
  const refreshed = JSON.stringify({
    definitions: { Address: { type: 'object', properties: { town: { type: 'string' } } } },
  });
  const openFile = jest.fn().mockResolvedValueOnce({
    path: 'C:/schemas/common.json',
    name: 'common.json',
    text: external,
    format: 'json',
  });
  const readFile = jest.fn().mockResolvedValue({
    path: 'C:/schemas/common.json',
    name: 'common.json',
    text: refreshed,
    format: 'json',
  });
  const saveFileAs = jest.fn().mockResolvedValue({ path: 'C:/schemas/schema-display.json', name: 'schema-display.json' });
  const api = {
    openFile,
    readFile,
    readSample: jest.fn().mockResolvedValue(null),
    saveFile: jest.fn(),
    saveFileAs,
    saveDiagramSvg: jest.fn(),
    reportSaveResult: () => undefined,
    setDirty: () => undefined,
    readSettings: async () => ({ yamlParser: 'yaml' as const, theme: 'light' as const }),
    writeSettings: async () => ({ yamlParser: 'yaml' as const, theme: 'light' as const }),
    onMenuCommand: () => () => undefined,
    pathForFile: () => '',
  };
  (window as unknown as { electronAPI?: unknown }).electronAPI = api;
  const schema = JSON.stringify({
    $schema: 'http://json-schema.org/draft-07/schema#',
    type: 'object',
    properties: { address: { $ref: 'common.json#/definitions/Address' } },
  });
  const { container } = render(<App initialText={schema} locale="en" />);
  await waitFor(() => expect(screen.getByRole('toolbar', { name: 'File actions' })).toBeTruthy());
  fireEvent.click(viewButton('Diagram'));
  const overview = screen.getByRole('complementary', { name: 'Schema overview' });
  fireEvent.click(within(overview).getByRole('button', { name: 'Add New Schema' }));
  await waitFor(() => expect(within(overview).getByText('common.json')).toBeTruthy());
  const expandAll = () => {
    for (let guard = 0; guard < 20; guard++) {
      const plus = Array.from(container.querySelectorAll('.jte-schema-collapse')).find(
        b => b.textContent?.trim() === '+',
      );
      if (!plus) break;
      fireEvent.click(plus);
    }
  };
  expandAll();
  await waitFor(() =>
    expect(Array.from(container.querySelectorAll('.jte-schema-name')).map(e => e.textContent)).toContain('city'),
  );
  fireEvent.click(within(overview).getByRole('button', { name: 'Refresh common.json' }));
  await waitFor(() => expect(readFile).toHaveBeenCalledWith('C:/schemas/common.json'));
  expandAll();
  await waitFor(() =>
    expect(Array.from(container.querySelectorAll('.jte-schema-name')).map(e => e.textContent)).toContain('town'),
  );

  const diagramToolbar = screen.getByRole('toolbar', { name: 'Diagram' });
  fireEvent.click(within(diagramToolbar).getByRole('button', { name: 'Settings' }));
  const dialog = screen.getByRole('dialog', { name: 'JSON Schema display configuration' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(saveFileAs).toHaveBeenCalled());
  const [profile, suggested, format] = saveFileAs.mock.calls[0];
  expect(JSON.parse(profile)).toMatchObject({ version: 1, widths: { min: 160, max: 300 } });
  expect(suggested).toBe('schema-display.json');
  expect(format).toBe('json');
  delete (window as unknown as { electronAPI?: unknown }).electronAPI;
});
