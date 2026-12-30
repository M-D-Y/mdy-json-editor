// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type { DocNode } from '@mdy-json-editor/core/document/types';
import type { EditorModel } from '@mdy-json-editor/core/editor/editor';

/** Подписывает компонент на модель: перерисовка при любом изменении документа, развёрнутости или истории. */
export function useEditor(editor: EditorModel): { rows: DocNode[]; version: number } {
  const subscribe = useCallback((listener: () => void) => editor.subscribe(listener), [editor]);
  const getSnapshot = useCallback(() => editor.version, [editor]);
  const version = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return useMemo(() => ({ rows: editor.getRows(), version }), [editor, version]);
}

export type { DocNode, EditorModel };
