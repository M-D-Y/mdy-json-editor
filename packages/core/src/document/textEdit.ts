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

// ─── Текстовые правки ────────────────────────────────────────────────────────

/** Замена отрезка текста: удалить removeLen символов с позиции pos и вставить insert. */
export interface TextEdit {
  pos: number;
  removeLen: number;
  insert: string;
}

export function applyTextEdit(text: string, edit: TextEdit): string {
  return text.slice(0, edit.pos) + edit.insert + text.slice(edit.pos + edit.removeLen);
}

/** Применяет набор непересекающихся правок. */
export function applyTextEdits(text: string, edits: TextEdit[]): string {
  if (edits.length === 0) return text;
  const sorted = [...edits].sort((a, b) => a.pos - b.pos);
  let out = '';
  let last = 0;
  for (const edit of sorted) {
    if (edit.pos < last) throw new Error('Overlapping text edits');
    out += text.slice(last, edit.pos) + edit.insert;
    last = edit.pos + edit.removeLen;
  }
  return out + text.slice(last);
}

/** Минимальная правка, превращающая a в b. */
export function diffTextEdit(a: string, b: string): TextEdit {
  const min = Math.min(a.length, b.length);
  let prefix = 0;
  while (prefix < min && a.charCodeAt(prefix) === b.charCodeAt(prefix)) prefix++;
  let suffix = 0;
  const maxSuffix = min - prefix;
  while (suffix < maxSuffix && a.charCodeAt(a.length - 1 - suffix) === b.charCodeAt(b.length - 1 - suffix)) {
    suffix++;
  }
  return {
    pos: prefix,
    removeLen: a.length - prefix - suffix,
    insert: b.slice(prefix, b.length - suffix),
  };
}

export function isWhitespace(ch: string): boolean {
  return ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n';
}
