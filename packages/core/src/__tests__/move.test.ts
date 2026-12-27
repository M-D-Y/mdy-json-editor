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

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

function must<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

function idOf(editor: EditorModel, path: (string | number)[]): string {
  let node = editor.getRows()[0];
  if (!node) throw new Error('Empty document');
  for (const seg of path) {
    const next = node.children.find(c => (typeof seg === 'number' ? c.index === seg : c.key === seg));
    if (!next) throw new Error(`Path not found: ${path.join('.')}`);
    node = next;
  }
  return node.id;
}

/** Значения детей узла: ключ или индекс → краткое значение. */
function order(editor: EditorModel, path: (string | number)[]): string[] {
  const node = editor.getNode(idOf(editor, path));
  if (!node) throw new Error('Node not found');
  return node.children.map(c => (c.key === null ? `[${c.index}]` : c.key));
}

describe('move', () => {
  it('moves object members down and up in JSON keeping the text tidy', () => {
    const editor = createEditor({ text: '{\n  "a": 1,\n  "b": 2,\n  "c": 3\n}' });
    const b = idOf(editor, ['b']);
    const moved = must(editor.move(b, 'down'));
    expect(editor.text).toBe('{\n  "a": 1,\n  "c": 3,\n  "b": 2\n}');
    expect(order(editor, [])).toEqual(['a', 'c', 'b']);
    expect(moved.id).toBe(idOf(editor, ['b']));
    must(editor.move(moved.id, 'up'));
    expect(editor.text).toBe('{\n  "a": 1,\n  "b": 2,\n  "c": 3\n}');
    expect(editor.move(idOf(editor, ['a']), 'up')).toMatchObject({ ok: false, error: 'Already at the top' });
    expect(editor.move(idOf(editor, ['c']), 'down')).toMatchObject({ ok: false, error: 'Already at the bottom' });
    expect(editor.move(idOf(editor, []), 'down')).toMatchObject({ ok: false });
  });

  it('moves array items', () => {
    const editor = createEditor({ text: '[\n  1,\n  2,\n  3\n]' });
    must(editor.move(idOf(editor, [0]), 'down'));
    expect(editor.text).toBe('[\n  2,\n  1,\n  3\n]');
    must(editor.move(idOf(editor, [2]), 'up'));
    expect(editor.text).toBe('[\n  2,\n  3,\n  1\n]');
    expect(order(editor, [])).toEqual(['[0]', '[1]', '[2]']);
  });

  it('moves container nodes with their children and comments', () => {
    const src = '{\n  // first\n  "a": {\n    "x": 1\n  },\n  "b": [1, 2], // tail\n  "c": 3\n}';
    const editor = createEditor({ text: src });
    must(editor.move(idOf(editor, ['c']), 'up'));
    expect(editor.text).toBe('{\n  // first\n  "a": {\n    "x": 1\n  },\n  "c": 3,\n  "b": [1, 2] // tail\n}');
    must(editor.move(idOf(editor, ['c']), 'up'));
    expect(editor.text).toBe('{\n  "c": 3,\n  // first\n  "a": {\n    "x": 1\n  },\n  "b": [1, 2] // tail\n}');
    expect(editor.valid).toBe(true);
    expect(editor.getNode(idOf(editor, ['a', 'x']))?.value).toBe(1);
  });

  it('moves YAML mappings and sequence items', () => {
    const editor = createEditor({ text: 'a: 1 # one\nb: 2\nc:\n  - x\n  - y: 1\n    z: 2\n  - w\n' });
    must(editor.move(idOf(editor, ['a']), 'down'));
    expect(editor.text).toBe('b: 2\na: 1 # one\nc:\n  - x\n  - y: 1\n    z: 2\n  - w\n');
    must(editor.move(idOf(editor, ['c', 2]), 'up'));
    expect(editor.text).toBe('b: 2\na: 1 # one\nc:\n  - x\n  - w\n  - y: 1\n    z: 2\n');
    expect(editor.valid).toBe(true);
    expect(editor.getNode(idOf(editor, ['c', 2, 'y']))?.value).toBe(1);
    expect(editor.getNode(idOf(editor, ['c', 2, 'z']))?.value).toBe(2);
  });

  it('is a single undo step and refuses single-line records', () => {
    const editor = createEditor({ text: '{\n  "a": 1,\n  "b": 2\n}' });
    must(editor.move(idOf(editor, ['a']), 'down'));
    expect(editor.undo()).toBe(true);
    expect(editor.text).toBe('{\n  "a": 1,\n  "b": 2\n}');
    expect(editor.redo()).toBe(true);
    expect(editor.text).toBe('{\n  "b": 2,\n  "a": 1\n}');
    const inline = createEditor({ text: '{"a": 1, "b": 2}' });
    expect(inline.move(idOf(inline, ['a']), 'down')).toMatchObject({ ok: false, error: 'Move is not supported here' });
    expect(inline.text).toBe('{"a": 1, "b": 2}');
  });
});
