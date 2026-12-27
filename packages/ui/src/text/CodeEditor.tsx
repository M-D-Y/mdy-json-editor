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

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Compartment, EditorState, StateEffect, StateField, type Extension } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
  type DecorationSet,
} from '@codemirror/view';
import { defaultKeymap, indentWithTab } from '@codemirror/commands';
import { bracketMatching, foldGutter, foldKeymap, indentOnInput, syntaxHighlighting, HighlightStyle } from '@codemirror/language';
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete';
import { json } from '@codemirror/lang-json';
import { yaml } from '@codemirror/lang-yaml';
import { tags } from '@lezer/highlight';
import type { Diagnostic, EditorModel } from '@mdy-json-editor/core';
import type { TextViewHandle } from '../textView.js';

export interface CodeEditorProps {
  editor: EditorModel;
  /** Только просмотр: текст нельзя изменить. */
  readOnly?: boolean;
  /** Пауза после ввода, по истечении которой текст уходит в модель. */
  debounceMs?: number;
  className?: string;
  ariaLabel?: string;
}

export interface MarkRange {
  from: number;
  to: number;
  message: string;
}

export type CodeEditorHandle = TextViewHandle;

const setMarks = StateEffect.define<MarkRange[]>();

/** Подчёркивания синтаксических ошибок; источник — модель документа. */
const marksField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    value = value.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(setMarks)) {
        value = Decoration.set(
          effect.value
            .filter(m => m.from < tr.state.doc.length)
            .map(m =>
              Decoration.mark({ class: 'jte-cm-error', title: m.message }).range(m.from, Math.min(Math.max(m.to, m.from + 1), tr.state.doc.length)),
            ),
        );
      }
    }
    return value;
  },
  provide: field => EditorView.decorations.from(field),
});

const highlight = HighlightStyle.define([
  { tag: tags.propertyName, color: '#0550ae' },
  { tag: tags.string, color: '#0a7d32' },
  { tag: tags.number, color: '#b5651d' },
  { tag: tags.bool, color: '#8250df' },
  { tag: tags.null, color: '#656d76' },
  { tag: tags.comment, color: '#656d76', fontStyle: 'italic' },
  { tag: tags.keyword, color: '#8250df' },
  { tag: tags.punctuation, color: '#57606a' },
]);

const theme = EditorView.theme({
  '&': { height: '100%', fontSize: '13px', backgroundColor: 'var(--jte-bg)', color: 'var(--jte-fg)' },
  '.cm-content': { fontFamily: 'var(--jte-mono)' },
  '.cm-gutters': { backgroundColor: 'var(--jte-head-bg)', color: 'var(--jte-muted)', border: 'none' },
  '.cm-activeLine': { backgroundColor: 'color-mix(in srgb, var(--jte-active) 45%, transparent)' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent' },
  '&.cm-focused .cm-cursor': { borderLeftColor: 'var(--jte-fg)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { backgroundColor: 'var(--jte-active)' },
  '.jte-cm-error': { textDecoration: 'underline wavy var(--jte-error)' },
});

/** Ошибки из модели документа в виде диапазонов для подчёркивания. */
export function errorMarks(diagnostics: readonly Diagnostic[]): MarkRange[] {
  return diagnostics.filter(d => d.severity === 'error').map(d => ({ from: d.offset, to: d.offset + Math.max(d.length, 0), message: `${d.message} (${d.line}:${d.column})` }));
}

/** Расширения редактируемости: переключаются Compartment без пересоздания вида. */
const editableExtensions = (readOnly: boolean): Extension[] => [
  EditorView.editable.of(!readOnly),
  EditorState.readOnly.of(readOnly),
];

/**
 * Текстовый вид документа на CodeMirror 6. Источник истины — модель: вид показывает её текст,
 * подчёркивает её ошибки и отдаёт ввод в модель после паузы; история общая с таблицей.
 */
export const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(function CodeEditor(
  { editor, readOnly = false, debounceMs = 250, className, ariaLabel = 'Document text' },
  ref,
) {
  const host = useRef<HTMLDivElement | null>(null);
  const view = useRef<EditorView | null>(null);
  const editableComp = useRef(new Compartment());
  const languageComp = useRef(new Compartment());
  const debounceRef = useRef(debounceMs);
  debounceRef.current = debounceMs;

  useImperativeHandle(
    ref,
    () => ({
      reveal(offset: number, length = 0) {
        const v = view.current;
        if (!v) return;
        const docLength = v.state.doc.length;
        const from = Math.max(0, Math.min(offset, docLength));
        const to = Math.max(from, Math.min(offset + Math.max(0, length), docLength));
        v.dispatch({ selection: { anchor: from, head: to }, scrollIntoView: true });
        v.focus();
      },
    }),
    [],
  );

  useEffect(() => {
    if (!host.current) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let group = 0;
    let applying = false;
    let language = editor.format;
    const canUndo = (): boolean => {
      const v = view.current;
      return Boolean(v && !v.state.readOnly);
    };

    // Ввод уходит в модель; серия правок без длинных пауз — один шаг истории.
    const flush = () => {
      const v = view.current;
      if (timer === undefined || !v) return;
      clearTimeout(timer);
      timer = undefined;
      const text = v.state.doc.toString();
      if (text === editor.text) return;
      applying = true;
      try {
        editor.setText(text, { group: `text:${group}` });
      } finally {
        applying = false;
      }
    };

    const undoKeymap = keymap.of([
      {
        key: 'Mod-z',
        run: () => {
          if (canUndo() && editor.canUndo) editor.undo();
          return true;
        },
        preventDefault: true,
      },
      {
        key: 'Mod-y',
        run: () => {
          if (canUndo() && editor.canRedo) editor.redo();
          return true;
        },
        preventDefault: true,
      },
      {
        key: 'Mod-Shift-z',
        run: () => {
          if (canUndo() && editor.canRedo) editor.redo();
          return true;
        },
        preventDefault: true,
      },
    ]);

    const extensions: Extension[] = [
      lineNumbers(),
      highlightActiveLineGutter(),
      highlightSpecialChars(),
      foldGutter(),
      drawSelection(),
      dropCursor(),
      EditorState.allowMultipleSelections.of(true),
      indentOnInput(),
      bracketMatching(),
      closeBrackets(),
      autocompletion(),
      highlightActiveLine(),
      syntaxHighlighting(highlight),
      marksField,
      theme,
      keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...completionKeymap, indentWithTab, ...foldKeymap]),
      undoKeymap,
      editableComp.current.of(editableExtensions(readOnly)),
      EditorView.updateListener.of(update => {
        if (!update.docChanged || applying) return;
        if (timer === undefined) group++;
        clearTimeout(timer);
        timer = setTimeout(flush, debounceRef.current);
      }),
      languageComp.current.of(editor.format === 'json' ? json() : yaml()),
    ];

    view.current = new EditorView({ state: EditorState.create({ doc: editor.text, extensions }), parent: host.current });
    const v = view.current;
    v.dispatch({ effects: setMarks.of(errorMarks(editor.diagnostics)) });

    // Модель изменилась (таблица, undo, открытие файла) — вид догоняет её текст.
    const unsubscribe = editor.subscribe(() => {
      const current = view.current;
      if (!current || applying) return;
      const text = editor.text;
      const shown = current.state.doc.toString();
      if (text !== shown) {
        if (timer !== undefined) {
          // Вид сам является источником изменения — модель уже знает его текст.
          clearTimeout(timer);
          timer = undefined;
        }
        applying = true;
        try {
          current.dispatch({ changes: { from: 0, to: shown.length, insert: text } });
        } finally {
          applying = false;
        }
      }
      current.dispatch({ effects: setMarks.of(errorMarks(editor.diagnostics)) });
      if (editor.format !== language) {
        language = editor.format;
        current.dispatch({ effects: languageComp.current.reconfigure(editor.format === 'json' ? json() : yaml()) });
      }
    });

    return () => {
      flush();
      unsubscribe();
      view.current?.destroy();
      view.current = null;
    };
    // Модель задаётся один раз; readOnly и язык обновляются через Compartment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  // Режим просмотра переключается без пересоздания вида.
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    v.dispatch({ effects: editableComp.current.reconfigure(editableExtensions(readOnly)) });
  }, [readOnly]);

  return <div ref={host} className={`jte-code${className ? ` ${className}` : ''}`} role="group" aria-label={ariaLabel} />;
});
