// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

import { describe, expect, it, vi } from '@jest/globals';
import { render, screen, fireEvent } from '@testing-library/react';
import { EmbeddedJsonField, en, registerLocale } from './index.js';

describe('web-embed lightweight entry', () => {
  it('renders and synchronizes a controlled JSON value', () => {
    const { rerender } = render(<EmbeddedJsonField value={'{"a": 1}'} label="Config" locale="en" />);
    expect(screen.getByText('Config')).toBeTruthy();
    expect(screen.getByRole('treegrid')).toBeTruthy();
    expect(screen.getByTitle('Document type').textContent).toContain('JSON');
    rerender(<EmbeddedJsonField value={'{"a": 2}'} label="Config" locale="en" />);
    expect(screen.getByRole('treegrid').textContent).toContain('2');
  });
  it('edits through the public entry and reports onChange', () => {
    const change = jest.fn();
    const { container } = render(<EmbeddedJsonField value={'{"a": 1}'} onChange={change} locale="en" />);
    const row = Array.from(container.querySelectorAll('.jte-row')).find(r => r.querySelector('.jte-key-text')?.textContent === 'a') as HTMLElement;
    fireEvent.mouseDown(row.querySelector('[data-column="value"]') as HTMLElement);
    fireEvent.keyDown(container.querySelector('[role="treegrid"]') as HTMLElement, { key: 'Enter' });
    const input = screen.getByLabelText('Value');
    fireEvent.change(input, { target: { value: '4' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(change.mock.calls[0][0]).toBe('{"a": 4}');
  });
  it('exports dictionaries and registers new locales from the main entry', () => {
    registerLocale('qa', { ...en, 'field.documentType': 'QA document type' });
    render(<EmbeddedJsonField value={'{"a": 1}'} locale="qa" />);
    expect(screen.getByTitle('QA document type')).toBeTruthy();
  });
  it('applies a custom locale without changing component code', () => {
    const messages = { de: { 'field.documentType': 'Dokumenttyp' } };
    render(<EmbeddedJsonField value={'{"a": 1}'} locale="de" messages={messages} />);
    expect(screen.getByTitle('Dokumenttyp')).toBeTruthy();
  });
});
