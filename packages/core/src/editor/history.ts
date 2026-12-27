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

import { applyTextEdit, diffTextEdit, type TextEdit } from '../document/textEdit.js';

interface HistoryEntry {
  redo: TextEdit;
  undo: TextEdit;
  group?: string;
}

/** История текстовых правок; записи с одинаковой группой сливаются в один шаг. */
export class History {
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];

  constructor(private readonly limit = 200) {}

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  /** Регистрирует переход текста current → next. */
  record(current: string, next: string, group?: string): void {
    const top = this.undoStack[this.undoStack.length - 1];
    if (group !== undefined && top && top.group === group) {
      const base = applyTextEdit(current, top.undo);
      top.redo = diffTextEdit(base, next);
      top.undo = inverseOf(base, top.redo);
      return;
    }
    const redo = diffTextEdit(current, next);
    this.undoStack.push({ redo, undo: inverseOf(current, redo), group });
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack = [];
  }

  popUndo(): TextEdit | undefined {
    const entry = this.undoStack.pop();
    if (!entry) return undefined;
    this.redoStack.push(entry);
    return entry.undo;
  }

  popRedo(): TextEdit | undefined {
    const entry = this.redoStack.pop();
    if (!entry) return undefined;
    this.undoStack.push(entry);
    return entry.redo;
  }

  clear(): void {
    this.undoStack = [];
    this.redoStack = [];
  }
}

function inverseOf(before: string, edit: TextEdit): TextEdit {
  return {
    pos: edit.pos,
    removeLen: edit.insert.length,
    insert: before.slice(edit.pos, edit.pos + edit.removeLen),
  };
}
