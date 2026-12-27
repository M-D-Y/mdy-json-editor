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

import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from '@testing-library/react';
import { createEditor } from '@mdy-json-editor/core';
import { JsonField } from './JsonField.js';

const css = readFileSync(join(__dirname, 'styles.css'), 'utf8');
const darkPreset = readFileSync(join(__dirname, 'styles', 'dark.css'), 'utf8');
const lightPreset = readFileSync(join(__dirname, 'styles', 'light.css'), 'utf8');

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
  expect(hex).toEqual([]);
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
  const { container, rerender } = render(<JsonField editor={editor} autoDark />);
  expect(container.querySelector('.jte-field')?.classList.contains('jte-auto-dark')).toBe(true);
  rerender(<JsonField editor={editor} />);
  expect(container.querySelector('.jte-field')?.classList.contains('jte-auto-dark')).toBe(false);
});
