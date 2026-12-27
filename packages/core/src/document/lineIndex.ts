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

import type { TextPosition } from './types.js';

/** Начала строк текста; переводит смещение в строку и колонку. */
export class LineIndex {
  private readonly starts: number[] = [0];

  constructor(private readonly text: string) {
    for (let i = 0; i < text.length; i++) {
      if (text.charCodeAt(i) === 10) this.starts.push(i + 1);
    }
  }

  get lineCount(): number {
    return this.starts.length;
  }

  /** Номер строки (с нуля), содержащей смещение. */
  lineAt(offset: number): number {
    let lo = 0;
    let hi = this.starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.starts[mid] <= offset) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  /** Начало строки по её номеру (с нуля). */
  lineOffset(line: number): number {
    return this.starts[line] ?? this.text.length;
  }

  lineStart(offset: number): number {
    return this.starts[this.lineAt(offset)];
  }

  /** Смещение первого символа перевода строки, заканчивающего строку. */
  lineEnd(offset: number): number {
    const next = this.starts[this.lineAt(offset) + 1];
    let end = next === undefined ? this.text.length : next - 1;
    if (end > offset && this.text.charCodeAt(end - 1) === 13) end--;
    return end;
  }

  position(offset: number): TextPosition {
    const line = this.lineAt(offset);
    return { line: line + 1, column: offset - this.starts[line] + 1 };
  }
}
