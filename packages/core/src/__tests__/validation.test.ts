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
import { createEditor } from '../editor/index.js';
import {
  draftOf,
  errorsToDiagnostics,
  pathFromInstancePath,
  validateData,
  validateOpenApiStructure,
  validateSchemaDocument,
  valueOf,
} from '../editor/validation.js';

describe('validation helpers', () => {
  it('reads the draft from $schema', () => {
    expect(draftOf('https://json-schema.org/draft/2020-12/schema')).toBe('2020');
    expect(draftOf('https://json-schema.org/draft/2019-09/schema')).toBe('2019');
    expect(draftOf('http://json-schema.org/draft-07/schema#')).toBe('07');
    expect(draftOf(undefined)).toBe('07');
  });

  it('converts instance paths', () => {
    expect(pathFromInstancePath('')).toEqual([]);
    expect(pathFromInstancePath('/a/b')).toEqual(['a', 'b']);
    expect(pathFromInstancePath('/items/0/name')).toEqual(['items', 0, 'name']);
    expect(pathFromInstancePath('/a~1b')).toEqual(['a/b']);
  });
});

describe('schema document against its metaschema', () => {
  it('accepts a valid JSON Schema', async () => {
    const editor = createEditor({ text: '{"$schema": "http://json-schema.org/draft-07/schema#", "type": "object", "properties": {"a": {"type": "string"}}}' });
    const result = await validateSchemaDocument(editor.getRows()[0]);
    expect(result.valid).toBe(true);
  });

  it('reports an invalid JSON Schema', async () => {
    const editor = createEditor({ text: '{"$schema": "http://json-schema.org/draft-07/schema#", "type": 42}' });
    const result = await validateSchemaDocument(editor.getRows()[0]);
    expect(result.valid).toBe(false);
    expect(result.errors[0].path).toEqual(['type']);
  });
});

describe('OpenAPI structure', () => {
  it('accepts a minimal valid document', () => {
    const editor = createEditor({ text: 'openapi: 3.0.0\ninfo:\n  title: T\n  version: "1"\npaths:\n  /pets:\n    get:\n      responses:\n        "200":\n          description: ok\n' });
    const result = validateOpenApiStructure(editor.getRows()[0], 'openapi', '3.0.0');
    expect(result).toEqual({ valid: true, errors: [] });
  });

  it('reports missing info, paths, responses and unknown methods', () => {
    const editor = createEditor({ text: 'openapi: 3.0.0\npaths:\n  /pets:\n    fetch: {}\n    get: {}\n' });
    const result = validateOpenApiStructure(editor.getRows()[0], 'openapi', '3.0.0');
    const messages = result.errors.map(e => e.message);
    expect(messages).toContain('OpenAPI requires an "info" object');
    expect(messages).toContain('"fetch" is not an HTTP method');
    expect(messages).toContain('An operation requires "responses"');
  });
});

describe('data against an external schema', () => {
  it('validates data and reports paths', async () => {
    const schema = { type: 'object', properties: { name: { type: 'string' }, age: { type: 'integer' } }, required: ['name'] };
    const ok = await validateData({ name: 'Ann', age: 3 }, schema);
    expect(ok.valid).toBe(true);
    const bad = await validateData({ age: 'x' }, schema);
    expect(bad.valid).toBe(false);
    expect(bad.errors.map(e => e.path)).toContainEqual(['name']);
    expect(bad.errors.map(e => e.path)).toContainEqual(['age']);
  });

  it('supports formats', async () => {
    const schema = { type: 'object', properties: { email: { type: 'string', format: 'email' } } };
    expect((await validateData({ email: 'a@b.co' }, schema)).valid).toBe(true);
    expect((await validateData({ email: 'nope' }, schema)).valid).toBe(false);
  });

  it('maps errors to diagnostics with offsets', async () => {
    const editor = createEditor({ text: '{\n  "name": 1\n}' });
    const root = editor.getRows()[0];
    const result = await validateData(valueOf(root), { type: 'object', properties: { name: { type: 'string' } } });
    const diagnostics = errorsToDiagnostics(result.errors, root);
    expect(diagnostics.length).toBe(1);
    expect(diagnostics[0].offset).toBeGreaterThan(0);
    expect(diagnostics[0].length).toBeGreaterThan(0);
  });
});

describe('editor validation', () => {
  it('validates a schema document and exposes errors', async () => {
    const editor = createEditor({ text: '{"$schema": "http://json-schema.org/draft-07/schema#", "type": 42}' });
    const errors = await editor.validate();
    expect(errors.length).toBeGreaterThan(0);
    expect(editor.validationErrors.length).toBeGreaterThan(0);
  });

  it('validates data against the schema option', async () => {
    const editor = createEditor({ text: '{"name": 1}', schema: { type: 'object', properties: { name: { type: 'string' } } } });
    const errors = await editor.validate();
    expect(errors.map(e => e.path)).toContainEqual(['name']);
    editor.setSchema(null);
    expect(await editor.validate()).toEqual([]);
  });

  it('accepts a schema given as YAML text', async () => {
    const editor = createEditor({ text: '{"name": 1}', schema: 'type: object\nproperties:\n  name:\n    type: string\n' });
    const errors = await editor.validate();
    expect(errors.length).toBe(1);
  });
});
