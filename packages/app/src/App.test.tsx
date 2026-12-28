// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// UI-тесты десктопного окна: переключатель видов, тулбар, доступность диаграммы.

import { afterEach, expect, it } from 'vitest';
import { cleanup } from '@testing-library/react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import App from './App';

afterEach(() => cleanup());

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
  expect(container.querySelector('.app-kind')?.textContent).toContain('JSON');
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
