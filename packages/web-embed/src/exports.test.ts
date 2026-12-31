// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

import { describe, expect, it } from '@jest/globals';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('published CSS entry points', () => {
  it('keeps all web-embed styles and theme presets present', () => {
    const root = resolve(process.cwd(), 'packages/web-embed');
    for (const file of ['styles.css', 'styles/light.css', 'styles/dark.css']) {
      expect(existsSync(resolve(root, file))).toBe(true);
    }
    expect(readFileSync(resolve(root, 'styles.css'), 'utf8')).toContain('MDY JSON Editor');
    const ui = JSON.parse(readFileSync(resolve(root, '../ui/package.json'), 'utf8'));
    const dialog = ui.exports['./dialog/styles.css'];
    expect(typeof dialog === 'string' && existsSync(resolve(root, '../ui', dialog))).toBe(true);
  });
});
