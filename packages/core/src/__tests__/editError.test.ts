// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// Ошибки операций редактора возвращают код и параметры, а не английский текст (пакет i18n).

import { describe, expect, it } from '@jest/globals';
import { createEditor } from '../editor/index.js';
import '../yaml.js';
import {
  addSchemaProperty,
  addSchemaItems,
  addSchemaBranch,
  removeSchemaBranch,
  renameSchemaKey,
  setSchemaKeyword,
  setSchemaType,
  setSchemaVersion,
} from '../editor/schemaEdit.js';
import { parseDefaultInput } from '../editor/schema.js';

describe('edit error codes', () => {
  it('returns codes for editor operations instead of message text', () => {
    const editor = createEditor({ text: '{"a": 1, "b": 2}' });
    const root = editor.getRows()[0]!;
    const a = root.children[0];
    const errors = [
      editor.remove(root.id),
      editor.move(root.id, 'up'),
      editor.setKey(a.id, 'b'),
      editor.setKey(a.id, ''),
      editor.insertChild(root.id, { key: 'a', value: { kind: 'value', valueType: 'number', value: 1 } }),
      editor.insertChild(a.id, { key: 'x', value: { kind: 'value', valueType: 'number', value: 1 } }),
      editor.setValue(a.id, { kind: 'value', valueType: 'integer', value: 1.5 }),
    ];
    for (const result of errors) {
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(typeof result.code).toBe('string');
        expect(result.code).not.toBe('');
        expect((result as { error?: unknown }).error).toBeUndefined();
      }
    }
    expect(errors[2]).toMatchObject({ code: 'key-exists', params: { key: 'b' } });
    expect(errors[4]).toMatchObject({ code: 'key-exists', params: { key: 'a' } });
    expect(errors[5]).toMatchObject({ code: 'scalar-children' });
    expect(errors[6]).toMatchObject({ code: 'expected-integer' });
  });

  it('returns codes for schema operations', () => {
    const editor = createEditor({
      text: JSON.stringify({
        $schema: 'http://json-schema.org/draft-07/schema#',
        type: 'object',
        properties: { value: { type: 'string' } },
      }),
    });
    const root = editor.getRows()[0]!;
    const value = editor.getNode(root.children.find(c => c.key === 'properties')!.children[0].id)!;
    const results = [
      setSchemaKeyword(editor, value.id, 'minLength', -1),
      setSchemaKeyword(editor, value.id, 'minimum', 'x'),
      setSchemaKeyword(editor, value.id, 'multipleOf', 0),
      setSchemaKeyword(editor, value.id, 'enum', ['a', {}]),
      setSchemaKeyword(editor, value.id, 'unknownKeyword', 'x'),
      setSchemaType(editor, value.id, 'bogus' as never),
      addSchemaProperty(editor, value.id, { name: '' }),
      addSchemaBranch(editor, value.id, 'anyOf'),
      renameSchemaKey(editor, value.id, ''),
      removeSchemaBranch(editor, value.id, 'oneOf', 0),
      removeSchemaBranch(editor, value.id, 'anyOf', 5),
      setSchemaVersion(createEditor({ text: '' }), 'draft-07'),
      addSchemaItems(editor, value.id),
    ];
    expect(results[0]).toMatchObject({ code: 'keyword-not-integer', params: { key: 'minLength' } });
    expect(results[1]).toMatchObject({ code: 'keyword-not-number', params: { key: 'minimum' } });
    expect(results[2]).toMatchObject({ code: 'multiple-of-positive' });
    expect(results[3]).toMatchObject({ code: 'keyword-bad-enum' });
    expect(results[4]).toMatchObject({ code: 'keyword-unsupported', params: { key: 'unknownKeyword' } });
    expect(results[5]).toMatchObject({ code: 'unknown-schema-type' });
    expect(results[6]).toMatchObject({ code: 'key-empty' });
    expect(results[10]).toMatchObject({ code: 'no-such-branch' });
    expect(results[11]).toMatchObject({ code: 'document-empty' });
    for (const result of results) {
      if (!result.ok) expect(result.message).toBeUndefined();
    }
    expect(parseDefaultInput('x', 'integer')).toEqual({ ok: false, code: 'not-number' });
    expect(parseDefaultInput('1.5', 'integer')).toEqual({ ok: false, code: 'expected-integer' });
  });
});
