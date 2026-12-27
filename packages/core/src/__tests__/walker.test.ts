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
import { isSchemaProperty, propertyInfoOf, resolveRef, schemaNodes, schemaRoots, schemaTypeLabel } from '../editor/schema.js';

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

const openapi = `openapi: 3.0.0
info:
  title: Petstore
  version: 1.0.0
paths:
  /pets:
    get:
      responses:
        '200':
          description: ok
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Pet'
components:
  schemas:
    Pet:
      type: object
      required: [id]
      properties:
        id:
          type: integer
          format: int64
        name:
          type: string
        tags:
          type: array
          items:
            type: string
        owner:
          $ref: '#/components/schemas/Owner'
    Owner:
      type: object
      properties:
        login:
          type: string
    Composed:
      allOf:
        - $ref: '#/components/schemas/Pet'
        - type: object
          properties:
            extra:
              type: string
`;

describe('schema walker', () => {
  it('finds schema roots in an OpenAPI document', () => {
    const editor = createEditor({ text: openapi });
    const roots = schemaRoots(editor.getRows()[0], 'openapi');
    const paths = roots.map(node => formatPath(node.getPath()));
    expect(paths).toContain('$.components.schemas.Pet');
    expect(paths).toContain('$.components.schemas.Owner');
    expect(paths).toContain('$.paths["/pets"].get.responses["200"].content["application/json"].schema');
  });

  it('walks nested schemas through keywords', () => {
    const editor = createEditor({ text: openapi });
    const nodes = schemaNodes(editor.getRows()[0], 'openapi');
    const paths = [...nodes].map(node => formatPath(node.getPath()));
    // items внутри tags
    expect(paths).toContain('$.components.schemas.Pet.properties.tags.items');
    // allOf: оба элемента — схемы
    expect(paths).toContain('$.components.schemas.Composed.allOf[0]');
    expect(paths).toContain('$.components.schemas.Composed.allOf[1]');
    expect(paths).toContain('$.components.schemas.Composed.allOf[1].properties.extra');
  });

  it('recognises properties only inside schema nodes', () => {
    const editor = createEditor({ text: openapi });
    const root = editor.getRows()[0];
    const nodes = schemaNodes(root, 'openapi');
    const pet = editor.getNode(idOf(editor, ['components', 'schemas', 'Pet']))!;
    const id = editor.getNode(idOf(editor, ['components', 'schemas', 'Pet', 'properties', 'id']))!;
    expect(isSchemaProperty(id, nodes)).toBe(true);
    expect(isSchemaProperty(pet, nodes)).toBe(false);
    // properties вне схемы (например, в info) не считается
    const data = createEditor({ text: '{"properties": {"a": {"type": "string"}}}' });
    expect(isSchemaProperty(data.getNode(idOf(data, ['properties', 'a']))!, schemaNodes(data.getRows()[0], 'data'))).toBe(false);
  });

  it('reads annotations and $ref of a property', () => {
    const editor = createEditor({ text: openapi });
    const owner = editor.getPropertyInfo(idOf(editor, ['components', 'schemas', 'Pet', 'properties', 'owner']))!;
    expect(owner.ref).toBe('#/components/schemas/Owner');
    expect(schemaTypeLabel(owner)).toBe('#/components/schemas/Owner');
    const id = editor.getPropertyInfo(idOf(editor, ['components', 'schemas', 'Pet', 'properties', 'id']))!;
    expect(id).toMatchObject({ type: 'integer', format: 'int64', required: true });
    const name = editor.getPropertyInfo(idOf(editor, ['components', 'schemas', 'Pet', 'properties', 'name']))!;
    expect(name.required).toBe(false);
  });

  it('resolves local $ref to the target node', () => {
    const editor = createEditor({ text: openapi });
    const target = editor.resolveRef(idOf(editor, ['components', 'schemas', 'Pet', 'properties', 'owner']));
    expect(target && formatPath(target.getPath())).toBe('$.components.schemas.Owner');
    expect(resolveRef(editor.getRows()[0], '#/components/schemas/Missing')).toBeNull();
    expect(resolveRef(editor.getRows()[0], 'https://example.com/schema.json')).toBeNull();
  });

  it('works for a plain JSON Schema document', () => {
    const editor = createEditor({ text: '{"$schema": "http://json-schema.org/draft-07/schema#", "type": "object", "properties": {"a": {"type": "string"}}}' });
    const nodes = schemaNodes(editor.getRows()[0], 'json-schema');
    const a = editor.getNode(idOf(editor, ['properties', 'a']))!;
    expect(isSchemaProperty(a, nodes)).toBe(true);
    expect(propertyInfoOf(a)?.type).toBe('string');
  });

  it('supports Swagger 2.0 definitions', () => {
    const editor = createEditor({ text: 'swagger: "2.0"\ninfo:\n  title: T\n  version: "1"\npaths: {}\ndefinitions:\n  Pet:\n    type: object\n    properties:\n      id:\n        type: integer\n' });
    const roots = schemaRoots(editor.getRows()[0], 'openapi');
    expect(roots.map(node => formatPath(node.getPath()))).toContain('$.definitions.Pet');
    expect(editor.getPropertyInfo(idOf(editor, ['definitions', 'Pet', 'properties', 'id']))).toMatchObject({ type: 'integer' });
  });
});

describe('required', () => {
  it('adds a name to required[] and removes it', () => {
    const editor = createEditor({ text: openapi });
    const nameId = idOf(editor, ['components', 'schemas', 'Pet', 'properties', 'name']);
    expect(editor.setRequired(nameId, true)).toEqual({ ok: true, value: undefined });
    // Массив был в flow-стиле — он остаётся flow-стилем.
    expect(editor.text).toContain('required: [id, name]');
    expect(editor.getPropertyInfo(nameId)?.required).toBe(true);
    expect(editor.setRequired(nameId, false)).toEqual({ ok: true, value: undefined });
    expect(editor.getPropertyInfo(nameId)?.required).toBe(false);
    expect(editor.text).toContain('required: [id]');
  });

  it('creates the required array when it is missing, as one history step', () => {
    const editor = createEditor({ text: openapi });
    const loginId = idOf(editor, ['components', 'schemas', 'Owner', 'properties', 'login']);
    expect(editor.setRequired(loginId, true)).toEqual({ ok: true, value: undefined });
    expect(editor.text).toMatch(/required:\s*\n\s*- login/);
    expect(editor.getPropertyInfo(loginId)?.required).toBe(true);
    // один undo убирает и массив, и имя
    expect(editor.undo()).toBe(true);
    expect(editor.text).not.toMatch(/required:\s*\n\s*- login/);
    expect(editor.getPropertyInfo(loginId)?.required).toBe(false);
  });

  it('works for JSON Schema documents', () => {
    const editor = createEditor({ text: '{"$schema": "http://json-schema.org/draft-07/schema#", "type": "object", "properties": {"a": {"type": "string"}}}' });
    const aId = idOf(editor, ['properties', 'a']);
    expect(editor.setRequired(aId, true)).toEqual({ ok: true, value: undefined });
    expect(editor.text).toMatch(/"required":\s*\[\s*"a"\s*\]/);
    expect(editor.setRequired(aId, false)).toEqual({ ok: true, value: undefined });
    // Опустевший массив required удаляется вместе с последним именем.
    expect(editor.text).not.toContain('"required"');
  });

  it('refuses nodes that are not schema properties', () => {
    const editor = createEditor({ text: openapi });
    const petId = idOf(editor, ['components', 'schemas', 'Pet']);
    expect(editor.setRequired(petId, true)).toMatchObject({ ok: false });
    const data = createEditor({ text: '{"a": 1}' });
    expect(data.setRequired(idOf(data, ['a']), true)).toMatchObject({ ok: false });
  });

  it('treats a missing required keyword as not required', () => {
    // В JSON Schema отсутствие required означает, что свойство необязательное.
    const editor = createEditor({ text: '{"$schema": "http://json-schema.org/draft-07/schema#", "type": "object", "properties": {"a": {"type": "string"}, "b": {"type": "string"}}}' });
    const aId = idOf(editor, ['properties', 'a']);
    const bId = idOf(editor, ['properties', 'b']);
    expect(editor.getPropertyInfo(aId)?.required).toBe(false);
    expect(editor.getPropertyInfo(bId)?.required).toBe(false);
    // Снятие галочки у необязательного свойства ничего не меняет.
    expect(editor.setRequired(aId, false)).toEqual({ ok: true, value: undefined });
    expect(editor.text).not.toContain('"required"');
    // Пустой массив required тоже означает «ничего не обязательно».
    const empty = createEditor({ text: '{"$schema": "http://json-schema.org/draft-07/schema#", "type": "object", "required": [], "properties": {"a": {"type": "string"}}}' });
    expect(empty.getPropertyInfo(idOf(empty, ['properties', 'a']))?.required).toBe(false);
    // Массив с другими именами: свойство не входит в него.
    const other = createEditor({ text: '{"$schema": "http://json-schema.org/draft-07/schema#", "type": "object", "required": ["x"], "properties": {"a": {"type": "string"}}}' });
    expect(other.getPropertyInfo(idOf(other, ['properties', 'a']))?.required).toBe(false);
  });
});
