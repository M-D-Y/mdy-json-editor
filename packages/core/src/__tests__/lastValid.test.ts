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

/** Ключи (или индексы) видимых строк — компактный снимок таблицы. */
function visible(editor: EditorModel): string[] {
  return editor.getRows().map(r => (r.key === null ? (r.index === null ? '$' : `[${r.index}]`) : r.key));
}

describe('last valid state on syntax errors', () => {
  it('keeps the table on the last valid state while the text has syntax errors', () => {
    const editor = createEditor({ text: '{"a": 1}' });
    expect(visible(editor)).toEqual(['$', 'a']);
    editor.setText('{"a": 1, "b": }');
    expect(editor.valid).toBe(false);
    expect(editor.diagnostics.length).toBeGreaterThan(0);
    // Таблица остаётся от последнего корректного состояния.
    expect(visible(editor)).toEqual(['$', 'a']);
    expect(editor.getNode('["a"]')?.value).toBe(1);
    // Правки заблокированы.
    expect(editor.setValue('["a"]', { kind: 'value', valueType: 'integer', value: 2 })).toMatchObject({ ok: false });
    // Исправление возвращает актуальное состояние.
    editor.setText('{"a": 1, "b": 2}');
    expect(editor.valid).toBe(true);
    expect(visible(editor)).toEqual(['$', 'a', 'b']);
    // Undo возвращает ошибочный текст — таблица показывает последнее корректное состояние (с b).
    expect(editor.undo()).toBe(true);
    expect(editor.valid).toBe(false);
    expect(visible(editor)).toEqual(['$', 'a', 'b']);
  });

  it('keeps the last valid state for yaml and updates after an edit', () => {
    const editor = createEditor({ text: 'a: 1\nb: 2\n' });
    editor.setText('a: 1\nb: [\n');
    expect(editor.valid).toBe(false);
    expect(visible(editor)).toEqual(['$', 'a', 'b']);
    editor.setText('a: 1\nb: 2\nc: 3\n');
    expect(visible(editor)).toEqual(['$', 'a', 'b', 'c']);
  });

  it('keeps expansion state of the last valid document', () => {
    const editor = createEditor({ text: '{"a": {"b": 1}}' });
    editor.expandAll();
    expect(visible(editor)).toEqual(['$', 'a', 'b']);
    editor.setText('{"a": {"b": ');
    expect(editor.valid).toBe(false);
    expect(visible(editor)).toEqual(['$', 'a', 'b']);
  });
});
