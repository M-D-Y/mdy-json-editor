// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import type { Diagnostic } from '@mdy-json-editor/core/document/types';
import { useT } from './i18n.js';

export interface MessagesProps {
  diagnostics: readonly Diagnostic[];
  /** Заголовок для сообщений об ошибке, если он нужен. */
  onSelect?: (diagnostic: Diagnostic) => void;
  maxHeight?: number | string;
  className?: string;
}

/** Список сообщений с позицией; выбор сообщения передаётся наружу (переход в тексте). */
export function Messages({ diagnostics, onSelect, maxHeight = 140, className }: MessagesProps) {
  const { t } = useT();
  if (diagnostics.length === 0) return null;
  return (
    <div className={`jte-messages${className ? ` ${className}` : ''}`} role="list" style={{ maxHeight, overflowY: 'auto' }}>
      {diagnostics.map((item, index) => {
        const body = (
          <>
            <span className={`jte-msg-sev jte-msg-${item.severity}`}>{item.severity === 'error' ? t('msg.error') : t('msg.warning')}</span>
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
            title={t('msg.goToPosition')}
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
