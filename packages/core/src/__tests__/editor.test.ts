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
import { detectFormat, formatPath } from '../document/index.js';

const json = `{\r
  // header comment\r
  "a": 1,\r
  "b.c": [1, 2, {"x": "y"}],\r
  "s": "old", // trailing\r
  "empty": {},\r
  "list": []\r
}`;

const yaml = `# top comment\r
openapi: 3.0.0     # aligned\r
info:\r
  title: "Petstore"   # quoted\r
  version: '1.0'\r
paths:\r
  /pets:\r
    get:\r
      responses:\r
        '200':\r
          description: ok\r
          content:\r
            application/json:      # c\r
              schema:\r
                $ref: '#/components/schemas/Pet'\r
components:\r
  schemas:\r
    Pet:\r
      type: object\r
      required:\r
        - id\r
        - name\r
      properties:\r
        id: {type: integer, format: int64}\r
        tags:\r
          type: array\r
          items: { $ref: '#/components/schemas/Tag' }\r
    multi:\r
      first line\r
      second line\r
    flags: [a, b, c]\r
    empty: {}\r
    emp: []\r
    none:\r
    tilde: ~\r
    base: &base\r
      x: 1\r
    derived:\r
      <<: *base\r
      y: 2\r
    z: *base\r
`;

/** Ключи (или индексы) видимых строк — компактный снимок таблицы. */
function visible(editor: EditorModel): string[] {
  return editor.getRows().map(r => (r.key === null ? (r.index === null ? '$' : `[${r.index}]`) : r.key));
}

/** Идентификатор узла по пути. */
function idOf(editor: EditorModel, path: (string | number)[]): string {
  let node = editor.getRows()[0];
  if (!node) throw new Error('Empty document');
  for (const seg of path) {
    const next = node.children.find(c => (typeof seg === 'number' ? c.index === seg : c.key === seg));
    if (!next) throw new Error(`Path not found: ${formatPath(path)}`);
    node = next;
  }
  return node.id;
}

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

function must<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

const str = (value: string) => ({ kind: 'value', valueType: 'string', value }) as const;
const int = (value: number) => ({ kind: 'value', valueType: 'integer', value }) as const;

describe('detectFormat', () => {
  it('chooses json for { and [ and yaml otherwise', () => {
    expect(detectFormat('{ "a": 1 }')).toBe('json');
    expect(detectFormat('\n[1]')).toBe('json');
    expect(detectFormat('a: 1')).toBe('yaml');
    expect(detectFormat('')).toBe('yaml');
  });
});

describe('JSON: round-trip and editing', () => {
  it('keeps the text byte-for-byte until an edit is made', () => {
    const editor = createEditor({ text: json });
    expect(editor.text).toBe(json);
    expect(editor.valid).toBe(true);
    expect(editor.documentKind.kind).toBe('data');
  });

  it('changes only the edited value and keeps comments', () => {
    const editor = createEditor({ text: json });
    must(editor.setValue(idOf(editor, ['s']), str('new')));
    expect(editor.text).toBe(json.replace('"old"', '"new"'));
    must(editor.setValue(idOf(editor, ['a']), { kind: 'value', valueType: 'number', value: 2.5 }));
    expect(editor.text).toContain('"a": 2.5,');
    must(editor.setValue(idOf(editor, ['b.c', 0]), str('one')));
    expect(editor.text).toContain('"b.c": ["one", 2, {"x": "y"}]');
  });

  it('adds a property to a block object and to an empty object', () => {
    const editor = createEditor({ text: json });
    must(editor.insertChild(idOf(editor, []), { key: 'c', value: int(1) }));
    expect(editor.text).toContain('"list": [],\r\n  "c": 1\r\n}');
    must(editor.insertChild(idOf(editor, ['empty']), { key: 'k', value: str('v') }));
    expect(editor.text).toContain('"empty": {\r\n    "k": "v"\r\n  },');
    expect(editor.valid).toBe(true);
    const one = createEditor({ text: '{"a": 1}' });
    must(one.insertChild(idOf(one, []), { key: 'b', value: int(2) }));
    expect(one.text).toBe('{"a": 1, "b": 2}');
  });

  it('appends array items and inserts before a given item', () => {
    const editor = createEditor({ text: json });
    must(editor.insertChild(idOf(editor, ['list']), { value: int(1) }));
    expect(editor.text).toContain('"list": [\r\n    1\r\n  ]');
    must(editor.insertChild(idOf(editor, ['b.c']), { value: int(0) }, { beforeId: idOf(editor, ['b.c', 0]) }));
    expect(editor.text).toContain('"b.c": [0, 1, 2, {"x": "y"}]');
    const block = createEditor({ text: '[\n  1,\n  2\n]' });
    must(block.insertChild(idOf(block, []), { value: int(3) }));
    expect(block.text).toBe('[\n  1,\n  2,\n  3\n]');
    must(block.insertChild(idOf(block, []), { value: int(0) }, { beforeId: idOf(block, [0]) }));
    expect(block.text).toBe('[\n  0,\n  1,\n  2,\n  3\n]');
  });

  it('removes first, middle, last and single-line members cleanly', () => {
    const remove = (path: (string | number)[], src = json): string => {
      const editor = createEditor({ text: src });
      must(editor.remove(idOf(editor, path)));
      expect(editor.valid).toBe(true);
      return editor.text;
    };
    const first = remove(['a']);
    expect(first.startsWith('{\r\n  // header comment\r\n  "b.c": [1, 2, {"x": "y"}],\r\n')).toBe(true);
    expect(remove(['s'])).toContain('"b.c": [1, 2, {"x": "y"}],\r\n  "empty": {},\r\n');
    expect(remove(['list'])).toBe(json.replace(',\r\n  "list": []', ''));
    expect(remove(['b.c', 0])).toContain('"b.c": [2, {"x": "y"}]');
    expect(remove(['b.c', 1])).toContain('"b.c": [1, {"x": "y"}]');
    expect(remove(['b.c', 2])).toContain('"b.c": [1, 2]');
    expect(remove([0], '{"a": 1, "b": 2, "c": 3}')).toBe('{"b": 2, "c": 3}');
    expect(remove([1], '{"a": 1, "b": 2, "c": 3}')).toBe('{"a": 1, "c": 3}');
    expect(remove([2], '{"a": 1, "b": 2, "c": 3}')).toBe('{"a": 1, "b": 2}');
  });

  it('renames a key without touching the rest', () => {
    const editor = createEditor({ text: json });
    const result = must(editor.setKey(idOf(editor, ['s']), 'renamed'));
    expect(editor.text).toContain('"renamed": "old", // trailing');
    expect(editor.getNode(result.id)?.key).toBe('renamed');
    expect(editor.setKey(result.id, 'a')).toEqual({ ok: false, error: 'Key "a" already exists' });
    expect(editor.setKey(idOf(editor, ['b.c', 1]), 'x')).toMatchObject({ ok: false });
  });

  it('converts value types', () => {
    const editor = createEditor({ text: '{"a": {"x": 1}, "b": 5}' });
    must(editor.setValue(idOf(editor, ['a']), { kind: 'array' }));
    expect(editor.text).toBe('{"a": [], "b": 5}');
    must(editor.setValue(idOf(editor, ['a']), { kind: 'value', valueType: 'boolean', value: 'true' }));
    expect(editor.text).toBe('{"a": true, "b": 5}');
    must(editor.setValue(idOf(editor, ['a']), { kind: 'value', valueType: 'null', value: null }));
    expect(editor.text).toBe('{"a": null, "b": 5}');
    must(editor.setValue(idOf(editor, ['b']), int(3)));
    expect(editor.text).toBe('{"a": null, "b": 3}');
    expect(editor.setValue(idOf(editor, ['b']), { kind: 'value', valueType: 'integer', value: '2.5' })).toMatchObject({ ok: false });
    expect(editor.setValue(idOf(editor, ['b']), { kind: 'value', valueType: 'number', value: '' })).toMatchObject({ ok: false });
    expect(editor.text).toBe('{"a": null, "b": 3}');
  });

  it('edits the root scalar and rejects edits of array keys', () => {
    const editor = createEditor({ text: '42', format: 'json' });
    must(editor.setValue(idOf(editor, []), str('answer')));
    expect(editor.text).toBe('"answer"');
    const list = createEditor({ text: '[1]' });
    expect(list.setKey(idOf(list, [0]), 'x')).toMatchObject({ ok: false });
  });

  it('reports syntax errors with line and column', () => {
    const editor = createEditor({ text: '{\n  "a": 1,\n  "b": \n}' });
    expect(editor.valid).toBe(false);
    expect(editor.diagnostics[0]).toMatchObject({ line: 4, column: 1, severity: 'error' });
    expect(editor.setValue(idOf(editor, ['a']), { kind: 'array' })).toMatchObject({
      ok: false,
      error: 'The document contains syntax errors and cannot be edited',
    });
  });
});

describe('YAML: round-trip and editing', () => {
  it('keeps the text byte-for-byte and reads the structure', () => {
    const editor = createEditor({ text: yaml });
    expect(editor.valid).toBe(true);
    expect(editor.text).toBe(yaml);
    expect(editor.documentKind).toEqual({ kind: 'openapi', version: '3.0.0' });
    expect(visible(editor)).toEqual(['$', 'openapi', 'info', 'title', 'version', 'paths', '/pets', 'components', 'schemas']);
    const multi = editor.getNode(idOf(editor, ['components', 'schemas', 'multi']));
    expect(multi?.value).toBe('first line second line');
    expect(editor.getNode(idOf(editor, ['components', 'schemas', 'none']))?.valueType).toBe('null');
    expect(editor.getNode(idOf(editor, ['components', 'schemas', 'tilde']))?.value).toBeNull();
    expect(editor.getNode(idOf(editor, ['paths', '/pets', 'get', 'responses', '200', 'description']))?.value).toBe('ok');
    expect(editor.getNode(idOf(editor, ['components', 'schemas', 'flags']))?.children.map(c => c.value)).toEqual(['a', 'b', 'c']);
  });

  it('changes one value and leaves every other line untouched', () => {
    const editor = createEditor({ text: yaml });
    const id = idOf(editor, ['components', 'schemas', 'Pet', 'properties', 'id', 'type']);
    must(editor.setValue(id, str('string')));
    expect(editor.text).toBe(yaml.replace('id: {type: integer, format: int64}', 'id: {type: string, format: int64}'));
    must(editor.setValue(idOf(editor, ['info', 'title']), str('New')));
    expect(editor.text).toContain('title: New   # quoted\r');
    must(editor.setValue(idOf(editor, ['info', 'version']), str('2.0')));
    expect(editor.text).toContain('version: "2.0"\r');
    must(editor.setValue(idOf(editor, ['info', 'version']), int(3)));
    expect(editor.text).toContain('version: 3\r');
  });

  it('fills an empty value after the colon', () => {
    const editor = createEditor({ text: 'none:\r\nempty2: # trailing comment on empty\r\nlast:\r\n' });
    must(editor.setValue(idOf(editor, ['none']), int(7)));
    expect(editor.text).toContain('none: 7\r\nempty2:');
    must(editor.setValue(idOf(editor, ['empty2']), str('v')));
    expect(editor.text).toContain('empty2: v # trailing comment on empty\r\n');
  });

  it('turns an empty value into a container', () => {
    const editor = createEditor({ text: 'a:\nb: 1\n' });
    must(editor.insertChild(idOf(editor, ['a']), { key: 'k', value: int(1) }));
    expect(editor.text).toBe('a:\n  k: 1\nb: 1\n');
    expect(editor.getNode(idOf(editor, ['a']))?.kind).toBe('object');
  });

  it('adds properties to block, flow and empty maps', () => {
    const editor = createEditor({ text: yaml });
    const pet = idOf(editor, ['components', 'schemas', 'Pet', 'properties']);
    must(editor.insertChild(pet, { key: 'name', value: str('name') }));
    expect(editor.text).toContain("items: { $ref: '#/components/schemas/Tag' }\r\n        name: name\r\n");
    must(editor.insertChild(idOf(editor, ['components', 'schemas', 'empty']), { key: 'q', value: int(1) }));
    expect(editor.text).toContain('empty: {\r\n      q: 1\r\n    }');
    const flow = createEditor({ text: 'a: { p: 1, q: 2 }\n' });
    must(flow.insertChild(idOf(flow, ['a']), { key: 'r', value: int(3) }));
    expect(flow.text).toBe('a: { p: 1, q: 2, r: 3 }\n');
    expect(editor.valid).toBe(true);
  });

  it('appends and prepends sequence items in the document style', () => {
    const editor = createEditor({ text: yaml });
    const req = idOf(editor, ['components', 'schemas', 'Pet', 'required']);
    must(editor.insertChild(req, { value: str('kind') }));
    expect(editor.text).toContain('        - name\r\n        - kind\r\n      properties:');
    must(editor.insertChild(req, { value: str('id0') }, { beforeId: idOf(editor, ['components', 'schemas', 'Pet', 'required', 0]) }));
    expect(editor.text).toContain('required:\r\n        - id0\r\n        - id\r\n');

    const single = createEditor({ text: 'a: [x, y]\nb: [ x ]\nc: []\nd:\n  - 1\n  - k: v\ne:\n- m\n- n\n' });
    must(single.insertChild(idOf(single, ['a']), { value: int(1) }));
    expect(single.text).toContain('a: [x, y, 1]');
    must(single.insertChild(idOf(single, ['b']), { value: int(1) }));
    expect(single.text).toContain('b: [ x, 1 ]');
    must(single.insertChild(idOf(single, ['c']), { value: int(1) }));
    expect(single.text).toContain('c: [\n  1\n]');
    must(single.insertChild(idOf(single, ['d']), { value: { kind: 'object' } }));
    expect(single.text).toContain('  - k: v\n  - {}\n');
    must(single.insertChild(idOf(single, ['e']), { value: int(0) }, { beforeId: idOf(single, ['e', 0]) }));
    expect(single.text).toContain('e:\n- 0\n- m\n- n\n');
    expect(single.valid).toBe(true);
  });

  it('removes block and flow nodes with their comments', () => {
    const editor = createEditor({ text: yaml });
    must(editor.remove(idOf(editor, ['components', 'schemas', 'Pet', 'properties', 'id'])));
    expect(editor.text).not.toContain('id: {type');
    expect(editor.text).toContain('      properties:\r\n        tags:');
    must(editor.remove(idOf(editor, ['info'])));
    expect(editor.text).not.toContain('title:');
    expect(editor.text).toContain('openapi: 3.0.0     # aligned\r\npaths:');
    must(editor.remove(idOf(editor, ['components', 'schemas', 'none'])));
    expect(editor.text).toContain('emp: []\r\n    tilde: ~\r\n');

    const flow = createEditor({ text: 'a: [x, y, z]\nb: {p: 1, q: 2}\nc:\n  - 1 # one\n  - 2\nd: 3\n' });
    must(flow.remove(idOf(flow, ['a', 0])));
    must(flow.remove(idOf(flow, ['a', 1])));
    expect(flow.text).toContain('a: [y]');
    must(flow.remove(idOf(flow, ['b', 'q'])));
    expect(flow.text).toContain('b: {p: 1}');
    must(flow.remove(idOf(flow, ['c', 0])));
    expect(flow.text).toContain('c:\n  - 2\nd: 3\n');
    expect(flow.valid).toBe(true);
  });

  it('renames keys with proper quoting', () => {
    const editor = createEditor({ text: yaml });
    must(editor.setKey(idOf(editor, ['info', 'title']), 'a: b'));
    expect(editor.text).toContain('  "a: b": "Petstore"');
    expect(editor.setKey(idOf(editor, ['info', 'version']), 'a: b')).toMatchObject({ ok: false });
  });

  it('keeps anchors and marks aliases read-only', () => {
    const editor = createEditor({ text: yaml });
    const base = editor.getNode(idOf(editor, ['components', 'schemas', 'base']));
    expect(base?.meta.anchor).toBe('base');
    must(editor.setValue(idOf(editor, ['components', 'schemas', 'base', 'x']), int(5)));
    expect(editor.text).toContain('&base\r\n      x: 5');
    const z = editor.getNode(idOf(editor, ['components', 'schemas', 'z']));
    expect(z?.meta.alias).toBe('base');
    expect(z?.readonly).toBe(true);
    // Алиас показывает текущее значение цели, а не копию на момент чтения.
    expect(z?.children[0]?.value).toBe(5);
    expect(editor.setValue(z!.id, { kind: 'array' })).toMatchObject({ ok: false });
    const merged = editor.getNode(idOf(editor, ['components', 'schemas', 'derived', 0]));
    expect(merged?.key).toBe('<<');
    expect(merged?.readonly).toBe(true);
  });

  it('reports syntax errors with positions and refuses edits', () => {
    const editor = createEditor({ text: 'a: [1, 2\nb: 3\n' });
    expect(editor.valid).toBe(false);
    expect(editor.diagnostics[0]).toMatchObject({ line: 2, column: 1 });
    expect(createEditor({ text: 'a: 1\n---\nb: 2\n' }).valid).toBe(false);
    const empty = createEditor({ text: '# only a comment\n' });
    expect(empty.valid).toBe(true);
    expect(empty.getRows()).toEqual([]);
    expect(empty.documentKind.kind).toBe('empty');
    expect(empty.insertChild('', { key: 'a', value: int(1) })).toMatchObject({ ok: false });
  });

  it('detects a JSON Schema document', () => {
    const schema = createEditor({ text: '$schema: http://json-schema.org/draft-07/schema#\ntype: object\nproperties:\n  a:\n    type: string\n' });
    expect(schema.documentKind.kind).toBe('json-schema');
    expect(createEditor({ text: 'swagger: "2.0"\npaths: {}\n' }).documentKind).toEqual({ kind: 'openapi', version: '2.0' });
    expect(createEditor({ text: 'type: object\nproperties: {}\n' }).documentKind.kind).toBe('json-schema');
    expect(createEditor({ text: 'a: 1\n' }).documentKind.kind).toBe('data');
  });
});

describe('paths and identifiers', () => {
  it('handles keys with dots, quotes, spaces and emoji, and duplicate keys', () => {
    const src = '{ "a.b": {"c.d": 1}, "quote\\"d": 2, "with space": 3, "üñï😀": 4, "dup": 1, "dup": 2 }';
    const editor = createEditor({ text: src });
    const dups = editor.getRows()[0].children.filter(c => c.key === 'dup');
    expect(dups.map(d => d.id)).toEqual(['["dup"]', '["dup"]#1']);
    must(editor.setValue(dups[1].id, int(9)));
    expect(editor.text).toContain('"dup": 1, "dup": 9');
    must(editor.setValue(idOf(editor, ['a.b', 'c.d']), int(5)));
    expect(editor.text).toContain('"c.d": 5');
    must(editor.setValue(idOf(editor, ['with space']), int(5)));
    expect(editor.text).toContain('"with space": 5');
    expect(formatPath(['a.b', 'x y', 0])).toBe('$["a.b"]["x y"][0]');
    expect(formatPath(['openapi', 3])).toBe('$.openapi[3]');

    const y = createEditor({ text: 'a.b:\n  k:\n    v: 1\n"emb😀": 2\n' });
    must(y.setValue(idOf(y, ['a.b', 'k', 'v']), int(2)));
    expect(y.text).toContain('v: 2');
  });
});

describe('expand and collapse', () => {
  it('expands to the default depth and follows explicit overrides', () => {
    const editor = createEditor({ text: '{"l1":{"l2":{"l3":{"l4":1}}}}' });
    expect(visible(editor)).toEqual(['$', 'l1', 'l2']);
    const l1 = idOf(editor, ['l1']);
    const l2 = idOf(editor, ['l1', 'l2']);
    editor.expand(l2);
    expect(visible(editor)).toEqual(['$', 'l1', 'l2', 'l3']);
    expect(editor.isExpanded(l2)).toBe(true);
    editor.collapse(l1);
    expect(visible(editor)).toEqual(['$', 'l1']);
    editor.toggle(l1);
    expect(visible(editor)).toEqual(['$', 'l1', 'l2', 'l3']);
    editor.expandAll();
    expect(visible(editor)).toEqual(['$', 'l1', 'l2', 'l3', 'l4']);
    editor.collapseAll();
    expect(visible(editor)).toEqual(['$']);
    // После «свернуть всё» узел l1 скрыт внутри корня: сначала разворачивается корень.
    editor.expand(idOf(editor, []));
    expect(visible(editor)).toEqual(['$', 'l1']);
    expect(createEditor({ text: '{"a":{"b":{"c":1}}}', defaultDepth: 0 }).getRows().map(r => r.key)).toEqual([null]);
  });

  it('collapses and expands whole subtrees', () => {
    const editor = createEditor({ text: '{"a":{"b":{"c":1}},"d":2}', defaultDepth: 10 });
    const a = idOf(editor, ['a']);
    editor.collapseDeep(a);
    expect(visible(editor)).toEqual(['$', 'a', 'd']);
    editor.expand(a);
    expect(visible(editor)).toEqual(['$', 'a', 'b', 'd']);
    editor.expandDeep(a);
    expect(visible(editor)).toEqual(['$', 'a', 'b', 'c', 'd']);
    editor.collapseDeep(a);
    editor.expandAll();
    expect(visible(editor)).toEqual(['$', 'a', 'b', 'c', 'd']);
  });

  it('keeps expansion state across edits', () => {
    const editor = createEditor({ text: '{"a":{"b":{"c":1}}}' });
    editor.expandAll();
    must(editor.setValue(idOf(editor, ['a', 'b', 'c']), int(2)));
    expect(visible(editor)).toEqual(['$', 'a', 'b', 'c']);
    expect(editor.getNode(idOf(editor, ['a', 'b', 'c']))?.value).toBe(2);
  });
});

describe('history', () => {
  it('undoes and redoes edits', () => {
    const editor = createEditor({ text: '{"a": 1}' });
    const a = idOf(editor, ['a']);
    must(editor.setValue(a, int(2)));
    must(editor.setValue(a, int(3)));
    expect(editor.text).toBe('{"a": 3}');
    expect(editor.undo()).toBe(true);
    expect(editor.text).toBe('{"a": 2}');
    expect(editor.undo()).toBe(true);
    expect(editor.text).toBe('{"a": 1}');
    expect(editor.undo()).toBe(false);
    expect(editor.redo()).toBe(true);
    expect(editor.text).toBe('{"a": 2}');
    must(editor.setValue(a, int(4)));
    expect(editor.redo()).toBe(false);
    expect(editor.text).toBe('{"a": 4}');
  });

  it('undoes structural edits and restores expansion', () => {
    const editor = createEditor({ text: '{"a": {}}' });
    const added = must(editor.insertChild(idOf(editor, ['a']), { key: 'b', value: int(1) }));
    expect(editor.getNode(added.id)?.key).toBe('b');
    expect(editor.undo()).toBe(true);
    expect(editor.text).toBe('{"a": {}}');
    expect(editor.getNode(added.id)).toBeUndefined();
    expect(editor.redo()).toBe(true);
    expect(editor.getNode(added.id)?.value).toBe(1);
    must(editor.remove(added.id));
    expect(editor.text).toBe('{"a": {}}');
    expect(editor.undo()).toBe(true);
    expect(editor.getNode(added.id)?.value).toBe(1);
  });

  it('merges steps of one group and shares history with setText', () => {
    const editor = createEditor({ text: '{"a": "x"}' });
    const a = idOf(editor, ['a']);
    must(editor.setValue(a, str('xy'), { group: 'g' }));
    must(editor.setValue(a, str('xyz'), { group: 'g' }));
    expect(editor.undo()).toBe(true);
    expect(editor.text).toBe('{"a": "x"}');
    editor.setText('{"a": "typed"}');
    expect(editor.text).toBe('{"a": "typed"}');
    expect(editor.undo()).toBe(true);
    expect(editor.text).toBe('{"a": "x"}');
    editor.setText('{"b": 0}', { record: false });
    expect(editor.canUndo).toBe(false);
  });

  it('limits the history length', () => {
    const editor = createEditor({ text: '{"a": 0}', historyLimit: 3 });
    for (let i = 1; i <= 5; i++) must(editor.setValue(idOf(editor, ['a']), int(i)));
    editor.undo();
    editor.undo();
    editor.undo();
    expect(editor.text).toBe('{"a": 2}');
    expect(editor.canUndo).toBe(false);
  });
});

describe('positions and formats', () => {
  it('maps a row to its position in the text', () => {
    const editor = createEditor({ text: '{\n  "a": {\n    "b": 1\n  }\n}' });
    expect(editor.positionOf(idOf(editor, ['a', 'b']))).toEqual({ line: 3, column: 5 });
    expect(editor.positionAt(0)).toEqual({ line: 1, column: 1 });
    expect(editor.nodeAt(editor.getNode(idOf(editor, ['a']))!.range.start)?.key).toBe('a');
  });

  it('switches the format and re-reads the same text', () => {
    const editor = createEditor({ text: '{"a": 1}' });
    editor.setFormat('yaml');
    expect(editor.format).toBe('yaml');
    expect(editor.getNode(idOf(editor, ['a']))?.value).toBe(1);
    expect(editor.text).toBe('{"a": 1}');
    editor.setFormat('json');
    expect(editor.format).toBe('json');
  });

  it('notifies subscribers on every change', () => {
    const editor = createEditor({ text: '{"a": 1}' });
    let calls = 0;
    const off = editor.subscribe(() => {
      calls++;
    });
    editor.expandAll();
    must(editor.setValue(idOf(editor, ['a']), int(2)));
    editor.undo();
    off();
    editor.collapseAll();
    expect(calls).toBe(3);
  });
});

describe('performance', () => {
  it('projects a JSON array of 10000 items quickly', () => {
    const items = Array.from({ length: 10000 }, (_, i) => ({ id: i, name: 'u' + i, tags: ['a', 'b'] }));
    const editor = createEditor({ text: JSON.stringify({ items }, null, 2) });
    const t0 = performance.now();
    const rows = editor.getRows();
    const ms = performance.now() - t0;
    // root, items и 10000 свёрнутых элементов
    expect(rows.length).toBe(10002);
    expect(editor.parseMs).toBeLessThan(1000);
    expect(ms).toBeLessThan(50);
    editor.expandAll();
    expect(editor.getRows().length).toBe(10000 * 6 + 2);
  });

  it('parses a YAML document of 1000 items within the budget', () => {
    const body = Array.from({ length: 1000 }, (_, i) => `  - id: ${i}\n    name: user${i}\n    tags: [a, b]\n    meta:\n      x: 1\n`).join('');
    const editor = createEditor({ text: 'items:\n' + body });
    console.log(`yaml parse of 1000 items: ${editor.parseMs.toFixed(0)} ms`);
    expect(editor.valid).toBe(true);
    // Ориентир 300–400 мс; порог с запасом, чтобы тест не зависел от нагрузки машины.
    expect(editor.parseMs).toBeLessThan(1000);
  });
});
