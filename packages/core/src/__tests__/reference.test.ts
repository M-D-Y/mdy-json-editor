// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// Эталонный прогон на реальном документе (test-data/test-JSON.json).
// Запускается последним: npm test → ... → test:reference.

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createEditor } from '../editor/index.js';

// От packages/core/src/__tests__ до корня репозитория — четыре уровня вверх.
const REFERENCE = fileURLToPath(new URL('../../../../test-data/test-JSON.json', import.meta.url));

/** Эталонный документ: массив из 10 справочников магазина. */
const text = readFileSync(REFERENCE, 'utf8');

describe('reference document test-JSON.json', () => {
  it('parses without errors', () => {
    const editor = createEditor({ text });
    expect(editor.valid).toBe(true);
    expect(editor.diagnostics.filter(d => d.severity === 'error')).toEqual([]);
    expect(editor.documentKind.kind).toBe('data');
  });

  it('has ten top-level items', () => {
    const editor = createEditor({ text });
    const root = editor.getRows()[0]!;
    expect(root.kind).toBe('array');
    expect(root.children.length).toBe(10);
    expect(root.children[0].children.map(c => c.key)).toEqual([
      'description',
      'id',
      'maxLevel',
      'name',
      'basicSkillPerLevel',
      'storeStructure',
    ]);
  });

  it('expands to the full row count', () => {
    const editor = createEditor({ text });
    editor.expandAll();
    expect(editor.getRows().length).toBe(977);
  });

  it('edits a cell and undoes back to the original text', () => {
    const editor = createEditor({ text });
    const root = editor.getRows()[0]!;
    const first = root.children[0];
    const name = first.children.find(c => c.key === 'name')!;
    const result = editor.setValue(name.id, { kind: 'value', valueType: 'string', value: 'SHOP_BASIC_EDITED' });
    expect(result.ok).toBe(true);
    expect(editor.text).toContain('SHOP_BASIC_EDITED');
    expect(editor.undo()).toBe(true);
    expect(editor.text).toBe(text);
  });

  it('parses within a reasonable time', () => {
    const editor = createEditor({ text });
    // Эталон — 31 КБ; разбор должен укладываться в доли секунды.
    expect(editor.parseMs).toBeLessThan(500);
  });
});
