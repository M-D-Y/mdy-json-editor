// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// Тесты операций редактирования JSON Schema для Design View.

import { describe, expect, it } from '@jest/globals';
import type { DocNode } from '../document/index.js';
import {
  addSchemaBranch,
  addSchemaItems,
  addSchemaProperty,
  removeSchemaBranch,
  removeSchemaDefinition,
  removeSchemaProperty,
  renameSchemaKey,
  setSchemaAdditional,
  setSchemaKeyword,
  setSchemaType,
  setSchemaVersion,
} from '../editor/schemaEdit.js';
import { createEditor, type EditorModel } from '../editor/index.js';

const DRAFT7 = 'http://json-schema.org/draft-07/schema#';

const BASE = {
  $schema: DRAFT7,
  type: 'object',
  title: 'Root',
  properties: {
    name: { type: 'string', minLength: 1 },
    age: { type: 'integer' },
    address: { type: 'object', properties: { city: { type: 'string' } } },
  },
  required: ['name'],
  'x-custom': { keep: true },
  definitions: { Pet: { type: 'object', properties: { name: { type: 'string' } } } },
};

function make(schema: object = BASE): EditorModel {
  return createEditor({ text: JSON.stringify(schema, null, 2) });
}

const rootOf = (editor: EditorModel): DocNode => editor.getRows()[0]!;

const childOf = (editor: EditorModel, parentId: string, key: string): DocNode | undefined =>
  editor.getNode(parentId)?.children.find(child => child.key === key);

const propOf = (editor: EditorModel, key: string): DocNode => {
  const root = rootOf(editor);
  const props = childOf(editor, root.id, 'properties')!;
  return props.children.find(child => child.key === key)!;
};

const parsed = (editor: EditorModel): Record<string, unknown> => JSON.parse(editor.text) as Record<string, unknown>;

describe('setSchemaKeyword / setSchemaType / setSchemaVersion', () => {
  it('sets, replaces and removes keywords, validating values', () => {
    const editor = make();
    const name = propOf(editor, 'name');
    expect(setSchemaKeyword(editor, name.id, 'maxLength', 10).ok).toBe(true);
    expect(setSchemaKeyword(editor, name.id, 'pattern', '^[a-z]+$').ok).toBe(true);
    expect(setSchemaKeyword(editor, name.id, 'format', 'email').ok).toBe(true);
    expect(setSchemaKeyword(editor, name.id, 'default', 'abc').ok).toBe(true);
    let nameNode = propOf(editor, 'name');
    expect(childOf(editor, nameNode.id, 'maxLength')?.value).toBe(10);
    expect(childOf(editor, nameNode.id, 'pattern')?.value).toBe('^[a-z]+$');
    expect(childOf(editor, nameNode.id, 'format')?.value).toBe('email');
    expect(childOf(editor, nameNode.id, 'default')?.value).toBe('abc');
    // Очистка удаляет ключ полностью.
    expect(setSchemaKeyword(editor, nameNode.id, 'format', '  ').ok).toBe(true);
    expect(setSchemaKeyword(editor, nameNode.id, 'default', undefined).ok).toBe(true);
    nameNode = propOf(editor, 'name');
    expect(childOf(editor, nameNode.id, 'format')).toBeUndefined();
    expect(childOf(editor, nameNode.id, 'default')).toBeUndefined();
    // Неверные значения отклоняются и не меняют документ.
    const before = editor.text;
    expect(setSchemaKeyword(editor, nameNode.id, 'maxLength', -1).ok).toBe(false);
    expect(setSchemaKeyword(editor, nameNode.id, 'maxLength', 1.5).ok).toBe(false);
    expect(setSchemaKeyword(editor, nameNode.id, 'multipleOf', 0).ok).toBe(false);
    expect(setSchemaKeyword(editor, nameNode.id, 'title', 42).ok).toBe(false);
    expect(setSchemaKeyword(editor, nameNode.id, 'default', { a: 1 }).ok).toBe(false);
    expect(setSchemaKeyword(editor, nameNode.id, 'unknown', 1).ok).toBe(false);
    expect(editor.text).toBe(before);
  });

  it('handles numeric, boolean, enum, examples and const keywords', () => {
    const editor = make();
    const age = propOf(editor, 'age');
    expect(setSchemaKeyword(editor, age.id, 'minimum', 0).ok).toBe(true);
    expect(setSchemaKeyword(editor, age.id, 'exclusiveMaximum', 120).ok).toBe(true);
    expect(setSchemaKeyword(editor, age.id, 'multipleOf', 2).ok).toBe(true);
    expect(setSchemaKeyword(editor, age.id, 'enum', [18, 21, 30]).ok).toBe(true);
    expect(setSchemaKeyword(editor, age.id, 'examples', [18, 21]).ok).toBe(true);
    expect(setSchemaKeyword(editor, age.id, 'const', 42).ok).toBe(true);
    const node = propOf(editor, 'age');
    expect(childOf(editor, node.id, 'minimum')?.value).toBe(0);
    expect(childOf(editor, node.id, 'exclusiveMaximum')?.value).toBe(120);
    expect(childOf(editor, node.id, 'multipleOf')?.value).toBe(2);
    expect(JSON.parse(editor.text).properties.age).toMatchObject({
      enum: [18, 21, 30],
      examples: [18, 21],
      const: 42,
    });
    // Пустой enum удаляет ключ.
    expect(setSchemaKeyword(editor, node.id, 'enum', []).ok).toBe(true);
    expect(childOf(editor, propOf(editor, 'age').id, 'enum')).toBeUndefined();
  });

  it('sets type and removes it for Any; old constraints are preserved', () => {
    const editor = make();
    const name = propOf(editor, 'name');
    expect(setSchemaType(editor, name.id, 'number').ok).toBe(true);
    let node = propOf(editor, 'name');
    expect(childOf(editor, node.id, 'type')?.value).toBe('number');
    // Старые minLength сохраняются (решение 5-A).
    expect(childOf(editor, node.id, 'minLength')?.value).toBe(1);
    expect(setSchemaType(editor, node.id, 'any').ok).toBe(true);
    node = propOf(editor, 'name');
    expect(childOf(editor, node.id, 'type')).toBeUndefined();
    expect(childOf(editor, node.id, 'minLength')?.value).toBe(1);
    expect(setSchemaType(editor, node.id, 'object').ok).toBe(true);
    expect(childOf(editor, propOf(editor, 'name').id, 'type')?.value).toBe('object');
  });

  it('changes the schema version by updating root $schema', () => {
    const editor = make();
    expect(setSchemaVersion(editor, '2020-12').ok).toBe(true);
    expect(parsed(editor).$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(setSchemaVersion(editor, '2019-09').ok).toBe(true);
    expect(parsed(editor).$schema).toBe('https://json-schema.org/draft/2019-09/schema');
    expect(setSchemaVersion(editor, 'draft-07').ok).toBe(true);
    expect(parsed(editor).$schema).toBe(DRAFT7);
  });

  it('preserves formatting, key order and custom keywords of untouched parts', () => {
    const editor = make();
    const before = editor.text;
    const name = propOf(editor, 'name');
    expect(setSchemaKeyword(editor, name.id, 'description', 'The name').ok).toBe(true);
    const age = propOf(editor, 'age');
    expect(setSchemaKeyword(editor, age.id, 'minimum', 1).ok).toBe(true);
    // Пользовательский ключ и форматирование не затронуты.
    expect(editor.text).toContain('"x-custom": {');
    expect(editor.text).toContain('"keep": true');
    expect(editor.text.split('\n').length).toBeGreaterThanOrEqual(before.split('\n').length);
    expect(editor.text).toContain('  "properties": {');
  });
});

describe('properties, items and definitions', () => {
  it('adds a property with a unique default name and type string', () => {
    const editor = make();
    const root = rootOf(editor);
    const added = addSchemaProperty(editor, root.id);
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.value.name).toBe('property1');
    const node = propOf(editor, 'property1');
    expect(childOf(editor, node.id, 'type')?.value).toBe('string');
    const added2 = addSchemaProperty(editor, root.id, { name: 'email' });
    expect(added2.ok).toBe(true);
    if (added2.ok) expect(added2.value.name).toBe('email');
    const duplicate = addSchemaProperty(editor, root.id, { name: 'email' });
    expect(duplicate.ok).toBe(false);
    expect(editor.valid).toBe(true);
  });

  it('creates the properties object when missing', () => {
    const editor = make({ $schema: DRAFT7, type: 'object' });
    const root = rootOf(editor);
    const added = addSchemaProperty(editor, root.id);
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    const props = childOf(editor, root.id, 'properties');
    expect(props?.kind).toBe('object');
    expect(props?.children.map(child => child.key)).toEqual(['property1']);
    const value = parsed(editor).properties as Record<string, unknown>;
    expect(value.property1).toEqual({ type: 'string' });
  });

  it('adds items to an array schema and reports tuple items as defined', () => {
    const editor = make({ $schema: DRAFT7, type: 'object', properties: { list: { type: 'array' }, tuple: { type: 'array', items: [{ type: 'string' }] } } });
    const listId = propOf(editor, 'list').id;
    const added = addSchemaItems(editor, listId);
    expect(added.ok).toBe(true);
    if (added.ok) expect(childOf(editor, listId, 'items')?.id).toBe(added.value.id);
    expect(childOf(editor, propOf(editor, 'list').id, 'items')?.kind).toBe('object');
    const tupleId = propOf(editor, 'tuple').id;
    expect(addSchemaItems(editor, tupleId).ok).toBe(false);
  });

  it('removes a required property together with its required entry in one undo step', () => {
    const editor = make({
      $schema: DRAFT7,
      type: 'object',
      properties: { name: { type: 'string' }, age: { type: 'integer' } },
      required: ['name'],
    });
    const name = propOf(editor, 'name');
    expect(removeSchemaProperty(editor, name.id).ok).toBe(true);
    let data = parsed(editor);
    expect(Object.keys(data.properties as object)).toEqual(['age']);
    expect(data.required).toBeUndefined();
    expect(editor.undo()).toBe(true);
    data = parsed(editor);
    expect(Object.keys(data.properties as object)).toEqual(['name', 'age']);
    expect(data.required).toEqual(['name']);
  });

  it('removes the properties container when the last property is deleted', () => {
    const editor = make({ $schema: DRAFT7, type: 'object', properties: { only: { type: 'string' } } });
    const only = propOf(editor, 'only');
    expect(removeSchemaProperty(editor, only.id).ok).toBe(true);
    expect(parsed(editor).properties).toBeUndefined();
  });

  it('renames a required property and keeps required[] in sync', () => {
    const editor = make();
    const name = propOf(editor, 'name');
    const renamed = renameSchemaKey(editor, name.id, 'fullName');
    expect(renamed.ok).toBe(true);
    if (!renamed.ok) return;
    expect(childOf(editor, renamed.value.id, 'minLength')?.value).toBe(1);
    expect(parsed(editor).required).toEqual(['fullName']);
    expect(propOf(editor, 'name')).toBeUndefined();
    expect(propOf(editor, 'fullName').id).toBe(renamed.value.id);
    expect(editor.undo()).toBe(true);
    expect(parsed(editor).required).toEqual(['name']);
  });

  it('removes and renames definitions', () => {
    const editor = make();
    const root = rootOf(editor);
    const definitions = childOf(editor, root.id, 'definitions')!;
    const pet = definitions.children[0];
    expect(renameSchemaKey(editor, pet.id, 'Animal').ok).toBe(true);
    expect(parsed(editor).definitions).toHaveProperty('Animal');
    expect(parsed(editor).definitions).not.toHaveProperty('Pet');
    const animal = childOf(editor, childOf(editor, rootOf(editor).id, 'definitions')!.id, 'Animal')!;
    expect(removeSchemaDefinition(editor, animal.id).ok).toBe(true);
    expect(parsed(editor).definitions).toBeUndefined();
  });
});

describe('additional, branches and Specified snapshot', () => {
  it('maps additionalProperties/additionalItems modes', () => {
    const editor = make();
    const address = propOf(editor, 'address');
    expect(setSchemaAdditional(editor, address.id, 'additionalProperties', 'forbidden').ok).toBe(true);
    expect(childOf(editor, address.id, 'additionalProperties')?.value).toBe(false);
    const schema = setSchemaAdditional(editor, address.id, 'additionalProperties', 'schema');
    expect(schema.ok).toBe(true);
    if (schema.ok) {
      expect(editor.getNode(schema.value.id)?.kind).toBe('object');
      // Повторный выбор Schema не пересоздаёт контейнер.
      const again = setSchemaAdditional(editor, address.id, 'additionalProperties', 'schema');
      expect(again.ok && again.value.id === schema.value.id).toBe(true);
    }
    expect(setSchemaAdditional(editor, address.id, 'additionalProperties', 'allowed').ok).toBe(true);
    expect(childOf(editor, address.id, 'additionalProperties')).toBeUndefined();
  });

  it('adds and removes composition branches', () => {
    const editor = make();
    const name = propOf(editor, 'name');
    const first = addSchemaBranch(editor, name.id, 'oneOf');
    expect(first.ok).toBe(true);
    const second = addSchemaBranch(editor, name.id, 'oneOf');
    expect(second.ok).toBe(true);
    expect((parsed(editor).properties as Record<string, { oneOf: unknown[] }>).name.oneOf).toEqual([{}, {}]);
    expect(removeSchemaBranch(editor, name.id, 'oneOf', 0).ok).toBe(true);
    expect((parsed(editor).properties as Record<string, { oneOf: unknown[] }>).name.oneOf).toEqual([{}]);
    expect(removeSchemaBranch(editor, propOf(editor, 'name').id, 'oneOf', 0).ok).toBe(true);
    expect((parsed(editor).properties as Record<string, Record<string, unknown>>).name.oneOf).toBeUndefined();
  });

  it('restores a removed property from a raw snapshot with insertRawChild', () => {
    const editor = make({
      $schema: DRAFT7,
      type: 'object',
      properties: { first: { type: 'string' }, second: { type: 'object', properties: { deep: { type: 'integer', minimum: 1 } } } },
      required: ['second'],
    });
    const second = propOf(editor, 'second');
    const raw = editor.text.slice(second.range.valueStart, second.range.valueEnd);
    const root = rootOf(editor);
    const props = childOf(editor, root.id, 'properties')!;
    const nextSibling = props.children[props.children.indexOf(second) + 1];
    expect(removeSchemaProperty(editor, second.id).ok).toBe(true);
    expect(parsed(editor).required).toBeUndefined();
    // Восстанавливаем фрагмент на прежнем месте и возвращаем required.
    const propsNow = childOf(editor, rootOf(editor).id, 'properties')!;
    const restored = editor.insertRawChild(propsNow.id, 'second', raw, nextSibling ? { beforeId: nextSibling.id } : {});
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    const requiredAgain = editor.setRequired(restored.value.id, true);
    expect(requiredAgain.ok).toBe(true);
    const restoredNode = editor.getNode(restored.value.id)!;
    expect(restoredNode.children.map(child => child.key)).toEqual(['type', 'properties']);
    expect(parsed(editor).required).toEqual(['second']);
    const keys = childOf(editor, rootOf(editor).id, 'properties')!.children.map(child => child.key);
    expect(keys).toEqual(['first', 'second']);
  });

  it('restores when the properties container itself had been removed', () => {
    const editor = make({ $schema: DRAFT7, type: 'object', properties: { only: { type: 'object', properties: { a: { type: 'string' } } } } });
    const root = rootOf(editor);
    const only = propOf(editor, 'only');
    const raw = editor.text.slice(only.range.valueStart, only.range.valueEnd);
    expect(removeSchemaProperty(editor, only.id).ok).toBe(true);
    expect(parsed(editor).properties).toBeUndefined();
    const created = editor.insertRawChild(root.id, 'properties', JSON.stringify({ only: JSON.parse(raw) }));
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect((parsed(editor).properties as Record<string, unknown>).only).toEqual(JSON.parse(raw));
  });
});
