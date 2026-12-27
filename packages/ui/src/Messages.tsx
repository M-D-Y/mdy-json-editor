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

import type { Diagnostic } from '@mdy-json-editor/core';

export interface MessagesProps {
  diagnostics: readonly Diagnostic[];
  /** Заголовок для сообщений об ошибке, если он нужен. */
  onSelect?: (diagnostic: Diagnostic) => void;
  maxHeight?: number | string;
  className?: string;
}

/** Список сообщений с позицией; выбор сообщения передаётся наружу (переход в тексте). */
export function Messages({ diagnostics, onSelect, maxHeight = 140, className }: MessagesProps) {
  if (diagnostics.length === 0) return null;
  return (
    <div className={`jte-messages${className ? ` ${className}` : ''}`} role="list" style={{ maxHeight, overflowY: 'auto' }}>
      {diagnostics.map((item, index) => {
        const body = (
          <>
            <span className={`jte-msg-sev jte-msg-${item.severity}`}>{item.severity === 'error' ? 'Error' : 'Warning'}</span>
            <span className="jte-msg-pos">
              {item.line}:{item.column}
            </span>
            <span className="jte-msg-text">{item.message}</span>
          </>
        );
        return onSelect ? (
          <button
            // Позиция в тексте однозначно идентифицирует сообщение.
            key={`${item.offset}-${index}`}
            type="button"
            role="listitem"
            className="jte-msg jte-msg-button"
            onClick={() => onSelect(item)}
            title="Go to position"
          >
            {body}
          </button>
        ) : (
          <div key={`${item.offset}-${index}`} role="listitem" className="jte-msg">
            {body}
          </div>
        );
      })}
    </div>
  );
}
