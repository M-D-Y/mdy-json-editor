// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { expect, it } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { render } from './test-rtl.js';
import { createEditor } from '@mdy-json-editor/core';
import { EmbeddedJsonField } from './EmbeddedJsonField.js';

const sourceRoot = resolve(process.cwd(), 'packages/ui/src');
const css = readFileSync(join(sourceRoot, 'styles.css'), 'utf8');
const darkPreset = readFileSync(join(sourceRoot, 'styles', 'dark.css'), 'utf8');
const lightPreset = readFileSync(join(sourceRoot, 'styles', 'light.css'), 'utf8');

/** Строки правил без блока токенов (до первой закрывающей скобки блока .jte-field/.jte-dialog). */
function ruleLines(source: string): string[] {
  const lines = source.split('\n');
  const out: string[] = [];
  let inTokens = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^:root \{/.test(trimmed)) inTokens = true;
    if (inTokens) {
      if (trimmed === '}') inTokens = false;
      continue;
    }
    if (/^\[data-jte-theme/.test(trimmed) || /^\.jte-theme-dark/.test(trimmed) || /^\.jte-auto-dark/.test(trimmed)) inTokens = true;
    if (inTokens) {
      if (trimmed === '}') inTokens = false;
      continue;
    }
    if (/^@media \(prefers-color-scheme: dark\)/.test(trimmed)) {
      out.push(trimmed);
      continue;
    }
    out.push(line);
  }
  return out;
}

it('keeps every color in tokens, not in rules', () => {
  const rules = ruleLines(css).join('\n');
  const hex = rules.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
  const rgb = rules.match(/rgb\(/g) ?? [];
  // Фолбэк неактивной кнопки переключателя: серый до появления токена
  // в старых пользовательских темах.
  expect(hex.filter(h => h !== '#475569')).toEqual([]);
  expect(rgb).toEqual([]);
});

it('declares the same color tokens in the light and dark presets', () => {
  // Геометрические и шрифтовые токены (radius, mono) общие для тем и в тёмном пресете не нужны.
  const SHARED = new Set(['--jte-radius', '--jte-mono', '--jte-font', '--jte-font-size']);
  const tokensOf = (source: string) =>
    [...source.matchAll(/(--jte-[a-z-]+):/g)].map(m => m[1]).filter(t => !SHARED.has(t)).sort();
  const light = tokensOf(lightPreset);
  const dark = tokensOf(darkPreset);
  expect(light.length).toBeGreaterThan(20);
  expect(dark).toEqual(light);
});

it('uses the light theme by default and the dark theme only on request', () => {
  // Светлые значения — значения по умолчанию на :root, тёмные — только на
  // [data-jte-theme='dark'] и в @media под .jte-auto-dark.
  expect(css).toMatch(/:root \{/);
  expect(css).toMatch(/\[data-jte-theme='dark'\],\s*\n\.jte-theme-dark \{/);
  expect(css).toMatch(/@media \(prefers-color-scheme: dark\) \{\s*\n\s*\.jte-auto-dark:not\(\[data-jte-theme='light'\]\)/);
});

it('lets a theme on the container override the defaults', () => {
  // Значения по умолчанию объявлены на :root и не задаются на .jte-field:
  // иначе они перекрыли бы унаследованные переменные темы с контейнера.
  expect(css).not.toMatch(/^\.jte-field,\s*$/m);
  expect(css).toMatch(/^:root \{/m);
  expect(css).not.toMatch(/^:where\(\.jte-field/m);
});

it('adds the autoDark class to the field and the dialog', () => {
  const editor = createEditor({ text: '{"a": 1}' });
  const { container, rerender } = render(<EmbeddedJsonField editor={editor} autoDark />);
  expect(container.querySelector('.jte-field')?.classList.contains('jte-auto-dark')).toBe(true);
  rerender(<EmbeddedJsonField editor={editor} />);
  expect(container.querySelector('.jte-field')?.classList.contains('jte-auto-dark')).toBe(false);
});

it('declares type badge backgrounds and zebra tokens in both presets', () => {
  const REQUIRED = [
    '--jte-type-string-bg',
    '--jte-type-number-bg',
    '--jte-type-integer-bg',
    '--jte-type-boolean-bg',
    '--jte-type-null-bg',
    '--jte-type-object-bg',
    '--jte-type-array-bg',
    '--jte-zebra',
    '--jte-guide',
    '--jte-tree-guide',
  ];
  for (const token of REQUIRED) {
    expect(lightPreset).toContain(`${token}:`);
    expect(darkPreset).toContain(`${token}:`);
    expect(css).toContain(`${token}:`);
  }
});

it('keeps tree guides readable in both themes (contrast >= 3:1)', () => {
  const token = (source: string, name: string) => new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(source)?.[1] ?? '';
  const luminance = (hex: string) => {
    const h = hex.replace('#', '');
    const channel = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const r = channel(parseInt(h.slice(0, 2), 16) / 255);
    const g = channel(parseInt(h.slice(2, 4), 16) / 255);
    const b = channel(parseInt(h.slice(4, 6), 16) / 255);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: string, b: string) => {
    const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (l1 + 0.05) / (l2 + 0.05);
  };
  // Направляющие — отдельный токен от разделителей колонок: он должен читаться
  // на всех фонах строк (фон, зебра, вложенные, hover; в светлой теме ещё и active).
  for (const [name, source, backgrounds] of [
    ['light', lightPreset, ['jte-bg', 'jte-zebra', 'jte-nested-bg', 'jte-hover', 'jte-active']],
    ['dark', darkPreset, ['jte-bg', 'jte-zebra', 'jte-nested-bg', 'jte-hover']],
  ] as const) {
    const guide = token(source, 'jte-tree-guide');
    expect(guide).toBeTruthy();
    for (const bg of backgrounds) {
      expect(ratio(guide, token(source, bg))).toBeGreaterThanOrEqual(3);
    }
  }
});

it('declares schema diagram tokens in both themes, including badges, dots and dim opacity', () => {
  const REQUIRED = [
    '--jte-schema-text',
    '--jte-schema-dot',
    '--jte-schema-card-bg',
    '--jte-schema-selected-bg',
    '--jte-schema-edge',
    '--jte-schema-ref-line',
    '--jte-schema-placeholder-stroke',
    '--jte-schema-dim-opacity',
    '--jte-type-number-badge-bg',
    '--jte-type-object-badge-bg',
    '--jte-type-integer-badge-bg',
    '--jte-type-string-badge-bg',
    '--jte-type-any-badge-bg',
  ];
  for (const token of REQUIRED) {
    expect(lightPreset).toContain(`${token}:`);
    expect(darkPreset).toContain(`${token}:`);
    expect(css).toContain(`${token}:`);
  }
  const dimLight = Number(/--jte-schema-dim-opacity:\s*([\d.]+)/.exec(lightPreset)?.[1]);
  const dimDark = Number(/--jte-schema-dim-opacity:\s*([\d.]+)/.exec(darkPreset)?.[1]);
  // Невыделенные блоки читаемы: непрозрачность 70–80%.
  expect(dimLight).toBeGreaterThanOrEqual(0.7);
  expect(dimLight).toBeLessThanOrEqual(0.8);
  expect(dimDark).toBeGreaterThanOrEqual(0.7);
  expect(dimDark).toBeLessThanOrEqual(0.8);
  // Карточки и optional-слова имеют сплошные границы; пунктир — только у плейсхолдеров/неактивных.
  expect(css).toMatch(/\.jte-schema-node\.jte-schema-optional > rect \{[^}]*stroke-dasharray: none;/);
  expect(css).toMatch(/\.jte-schema-placeholder rect \{[^}]*stroke-dasharray: 4 3;/);
  expect(css).toMatch(/\.jte-schema-canvas \{[^}]*radial-gradient/);
});
