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

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type { DocNode, EditorModel } from '@mdy-json-editor/core';

/** Подписывает компонент на модель: перерисовка при любом изменении документа, развёрнутости или истории. */
export function useEditor(editor: EditorModel): { rows: DocNode[]; version: number } {
  const subscribe = useCallback((listener: () => void) => editor.subscribe(listener), [editor]);
  const getSnapshot = useCallback(() => editor.version, [editor]);
  const version = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return useMemo(() => ({ rows: editor.getRows(), version }), [editor, version]);
}

export type { DocNode, EditorModel };
