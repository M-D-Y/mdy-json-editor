// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

describe('published CSS entry points', () => {
  it('keeps all web-embed styles and theme presets present', () => {
    const root = dirname(fileURLToPath(import.meta.url)) + '/..';
    for (const file of ['styles.css', 'styles/light.css', 'styles/dark.css']) {
      expect(existsSync(resolve(root, file))).toBe(true);
    }
    expect(readFileSync(resolve(root, 'styles.css'), 'utf8')).toContain('MDY JSON Editor');
    const ui = JSON.parse(readFileSync(resolve(root, '../ui/package.json'), 'utf8'));
    const dialog = ui.exports['./dialog/styles.css'];
    expect(typeof dialog === 'string' && existsSync(resolve(root, '../ui', dialog))).toBe(true);
  });
});
