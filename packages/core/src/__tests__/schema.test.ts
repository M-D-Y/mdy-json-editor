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

import { describe, expect, it } from 'vitest';
import { createEditor, type EditorModel } from '../editor/index.js';
import { formatPath } from '../document/index.js';
import { scalarToken } from '../editor/index.js';

/** Идентификатор узла по пути (через дерево, включая свёрнутые узлы). */
function idOf(editor: EditorModel, path: (string | number)[]): string {
  const root = editor.getRows()[0];
  if (!root) throw new Error('Empty document');
  let node = root;
  for (const seg of path) {
    const next = node.children.find(c => (typeof seg === 'number' ? c.index === seg : c.key === seg));
    if (!next) throw new Error(`Path not found: ${formatPath(path)}`);
    node = next;
  }
  return node.id;
}

const json = `{
  "openapi": "3.0.0",
  "components": {
    "schemas": {
      "Pet": {
        "type": "object",
        "required": ["id", "name"],
        "properties": {
          "id": { "type": "integer", "format": "int64", "default": 7 },
          "name": { "type": "string" },
          "active": { "type": "boolean", "default": false },
          "status": { "type": "string", "enum": ["available", "sold"] },
          "tag": { "$ref": "#/components/schemas/Tag" }
        }
      }
    }
  }
}`;

const prop = (...keys: string[]): string[] => ['components', 'schemas', 'Pet', 'properties', ...keys];

describe('schema properties: recognition', () => {
  it('reads type, format, enum and default of a property subschema', () => {
    const editor = createEditor({ text: json });
    const id = editor.getPropertyInfo(idOf(editor, prop('id')));
    expect(id).toMatchObject({
      type: 'integer',
      format: 'int64',
      enumItems: [],
      hasEnum: false,
      default: 7,
      hasDefault: true,
      defaultType: 'integer',
    });
    const name = editor.getPropertyInfo(idOf(editor, prop('name')));
    expect(name).toMatchObject({ type: 'string', format: null, hasDefault: false, hasEnum: false, defaultType: 'string' });
    const status = editor.getPropertyInfo(idOf(editor, prop('status')));
    expect(status).toMatchObject({ hasEnum: true, enumItems: ['available', 'sold'] });
    expect(status!.enumItems.map(scalarToken).join(', ')).toBe('available, sold');
    const tag = editor.getPropertyInfo(idOf(editor, prop('tag')));
    expect(tag).toMatchObject({ type: null, defaultType: null, format: null });
  });

  it('returns null outside the properties map and outside schema documents', () => {
    const editor = createEditor({ text: json });
    expect(editor.getPropertyInfo(idOf(editor, ['components']))).toBeNull();
    expect(editor.getPropertyInfo(idOf(editor, prop()))).toBeNull();
    expect(editor.getPropertyInfo('missing')).toBeNull();
    const data = createEditor({ text: '{"properties": {"a": {"type": "string", "format": "email"}}}' });
    expect(data.documentKind.kind).toBe('data');
    expect(data.getPropertyInfo(idOf(data, ['properties', 'a']))).toBeNull();
    const plainSchema = createEditor({ text: '{"$schema": "x", "type": "object", "properties": {"a": {"type": "string"}}}' });
    expect(plainSchema.getPropertyInfo(idOf(plainSchema, ['properties', 'a']))).toMatchObject({ type: 'string' });
  });
});

describe('schema properties: editing annotations', () => {
  it('sets, replaces and removes format without touching the rest', () => {
    const editor = createEditor({ text: json });
    const nameId = idOf(editor, prop('name'));
    expect(editor.setPropertyField(nameId, 'format', 'email')).toEqual({ ok: true, value: undefined });
    expect(editor.text).toContain('"name": { "type": "string", "format": "email" }');
    // замена существующего ключа
    expect(editor.setPropertyField(idOf(editor, prop('id')), 'format', 'int32')).toMatchObject({ ok: true });
    expect(editor.text).toContain('"format": "int32"');
    // удаление
    expect(editor.setPropertyField(nameId, 'format', null)).toMatchObject({ ok: true });
    expect(editor.text).not.toContain('"name": { "type": "string", "format"');
    // повторное удаление отсутствующего ключа — успех без изменений
    const before = editor.text;
    expect(editor.setPropertyField(nameId, 'format', '')).toMatchObject({ ok: true });
    expect(editor.text).toBe(before);
    // остальной документ не изменился
    expect(editor.text).toContain('"required": ["id", "name"]');
    expect(editor.text).toContain('"status": { "type": "string", "enum": ["available", "sold"] }');
  });

  it('creates, replaces and removes enum as one history step', () => {
    const editor = createEditor({ text: json });
    const nameId = idOf(editor, prop('name'));
    expect(editor.setPropertyField(nameId, 'enum', 'a, 1, true, null')).toEqual({ ok: true, value: undefined });
    expect(editor.text).toContain('"enum": ["a", 1, true, null]');
    const info = editor.getPropertyInfo(nameId)!;
    expect(info.enumItems).toEqual(['a', 1, true, null]);
    expect(info.enumItems.map(scalarToken)).toEqual(['a', '1', 'true', 'null']);
    // один undo убирает созданный ключ целиком
    expect(editor.undo()).toBe(true);
    expect(editor.text).toBe(json);
    expect(editor.redo()).toBe(true);
    expect(editor.text).toContain('"enum": ["a", 1, true, null]');
    // замена существующего массива
    expect(editor.setPropertyField(idOf(editor, prop('status')), 'enum', 'pending, sold')).toMatchObject({ ok: true });
    expect(editor.text).toContain('"enum": ["pending", "sold"]');
    // удаление
    expect(editor.setPropertyField(idOf(editor, prop('status')), 'enum', '')).toMatchObject({ ok: true });
    expect(editor.getPropertyInfo(idOf(editor, prop('status')))!.hasEnum).toBe(false);
  });

  it('sets and removes default by the property type and validates numbers', () => {
    const editor = createEditor({ text: json });
    const nameId = idOf(editor, prop('name'));
    expect(editor.setPropertyField(nameId, 'default', 'Ann')).toMatchObject({ ok: true });
    expect(editor.text).toContain('"name": { "type": "string", "default": "Ann" }');
    expect(editor.setPropertyField(idOf(editor, prop('id')), 'default', '42')).toMatchObject({ ok: true });
    expect(editor.text).toContain('"default": 42');
    expect(editor.setPropertyField(idOf(editor, prop('id')), 'default', 'abc')).toMatchObject({ ok: false });
    expect(editor.setPropertyField(idOf(editor, prop('id')), 'default', '1.5')).toMatchObject({ ok: false });
    expect(editor.setPropertyField(idOf(editor, prop('active')), 'default', 'true')).toMatchObject({ ok: true });
    expect(editor.text).toContain('"active": { "type": "boolean", "default": true }');
    // без скалярного type default не задаётся
    expect(editor.setPropertyField(idOf(editor, prop('tag')), 'default', 'x')).toMatchObject({ ok: false });
    // удаление
    expect(editor.setPropertyField(nameId, 'default', null)).toMatchObject({ ok: true });
    expect(editor.text).not.toContain('"default": "Ann"');
  });

  it('keeps YAML comments and formatting when editing annotations', () => {
    const yaml = [
      '# header',
      'openapi: 3.0.0',
      'components:',
      '  schemas:',
      '    Pet:',
      '      type: object',
      '      properties:',
      '        name:',
      '          type: string            # a comment',
      '          format: email           # fmt comment',
      '        status:',
      '          type: string',
      '          enum: [available, sold]',
      '',
    ].join('\n');
    const editor = createEditor({ text: yaml });
    const nameId = idOf(editor, prop('name'));
    expect(editor.setPropertyField(nameId, 'format', 'uuid')).toMatchObject({ ok: true });
    expect(editor.text).toContain('format: uuid           # fmt comment');
    expect(editor.text).toContain('type: string            # a comment');
    expect(editor.text).toContain('# header');
    expect(editor.setPropertyField(idOf(editor, prop('status')), 'enum', 'new, archived')).toMatchObject({ ok: true });
    expect(editor.text).toContain('enum: [new, archived]');
    expect(editor.text).toContain('format: uuid           # fmt comment');
    // создание enum и один undo
    expect(editor.setPropertyField(nameId, 'enum', 'a, b')).toMatchObject({ ok: true });
    expect(editor.text).toContain('enum: [a, b]');
    const withEnum = editor.text;
    expect(editor.undo()).toBe(true);
    expect(editor.text).not.toContain('enum: [a, b]');
    expect(editor.text).toContain('enum: [new, archived]');
    expect(editor.redo()).toBe(true);
    expect(editor.text).toBe(withEnum);
    // default добавляется последним ключом подсхемы
    expect(editor.setPropertyField(nameId, 'default', 'me')).toMatchObject({ ok: true });
    expect(editor.text).toContain('default: me');
  });

  it('refuses annotations when the document has syntax errors', () => {
    const editor = createEditor({ text: '{"openapi": "3.0.0", "components": {' });
    const name = editor.setPropertyField('[]', 'format', 'email');
    expect(name).toMatchObject({ ok: false });
  });
});
