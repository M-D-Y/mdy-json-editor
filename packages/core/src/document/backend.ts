// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import type { Diagnostic, DocFormat, DocNode, EditValue, ParsedDoc } from './types.js';
import { NodeRegistry } from './node.js';

/** Разбор текста в дерево узлов и сериализация новых значений и ключей. */
export interface DocBackend {
  readonly format: DocFormat;
  parse(text: string): ParsedDoc;
  /** Однострочный текст значения. */
  serializeValue(value: EditValue): string;
  /** Текст ключа. */
  serializeKey(key: string): string;
}

export function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

export function detectEol(text: string): string {
  return text.includes('\r\n') ? '\r\n' : '\n';
}

/** Единица отступа документа: отступ первой вложенной строки. */
export function detectIndentUnit(text: string, format: DocFormat): string {
  const match = /(?:^|\n)([ \t]+)\S/.exec(text);
  if (!match) return '  ';
  const ws = match[1];
  if (format === 'json' && /^\t+$/.test(ws)) return ws;
  return ws.length <= 8 ? ws : '  ';
}

/** Собирает результат разбора. */
export function finishParse(
  format: DocFormat,
  registry: NodeRegistry,
  root: DocNode | null,
  diagnostics: Diagnostic[],
  text: string,
  startedAt: number,
): ParsedDoc {
  return {
    format,
    root,
    index: registry.index,
    diagnostics,
    valid: !diagnostics.some(d => d.severity === 'error'),
    eol: detectEol(text),
    indentUnit: detectIndentUnit(text, format),
    parseMs: now() - startedAt,
  };
}
