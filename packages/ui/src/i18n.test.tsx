// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { expect, it } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import { EmbeddedJsonField } from './EmbeddedJsonField.js';
import { formatEditError, getLocaleMessages, I18nProvider, registerLocale } from './i18n.js';
import { en, ru } from './locales/index.js';

it('Russian and English dictionaries have the same complete set of non-empty keys', () => {
  const ruKeys = Object.keys(ru).sort();
  const enKeys = Object.keys(en).sort();
  expect(enKeys).toEqual(ruKeys);
  for (const key of ruKeys) {
    expect(typeof ru[key as keyof typeof ru]).toBe('string');
    expect((ru[key as keyof typeof ru] as string).length).toBeGreaterThan(0);
    expect((en[key as keyof typeof en] as string).length).toBeGreaterThan(0);
  }
});

it('Russian is the default and English is available through the locale prop', () => {
  const { rerender } = render(<EmbeddedJsonField value={'{"a": 1}'} />);
  expect(screen.getByTitle('Тип документа')).toBeTruthy();
  rerender(<EmbeddedJsonField locale="en" value={'{"a": 1}'} />);
  expect(screen.getByTitle('Document type')).toBeTruthy();
});

it('new languages are dictionaries without component changes', () => {
  const de = { ...en, 'field.documentType': 'Dokumenttyp' } as typeof en;
  registerLocale('de', de);
  expect(getLocaleMessages('de')['field.documentType']).toBe('Dokumenttyp');
  const { getByTitle } = render(<EmbeddedJsonField locale="de" value={'{"a": 1}'} />);
  expect(getByTitle('Dokumenttyp')).toBeTruthy();
});

it('I18nProvider overrides the default locale for the whole tree', () => {
  render(<I18nProvider locale="en"><EmbeddedJsonField value={'{"a": 1}'} /></I18nProvider>);
  expect(screen.getByTitle('Document type')).toBeTruthy();
});

it('formats core error codes with parameters', () => {
  const t = (key: keyof typeof ru, vars?: Record<string, string | number>) => {
    const value = ru[key];
    return vars ? value.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? String(vars[name]) : m)) : value;
  };
  expect(formatEditError({ code: 'key-exists', params: { key: 'name' } }, ru, t)).toContain('name');
  expect(formatEditError({ code: 'move-edge', params: { direction: 'down' } }, en, t)).toBeTruthy();
});
