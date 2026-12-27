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

import { parseTree } from 'jsonc-parser';
import type { Node as JsonNode, ParseError } from 'jsonc-parser';
import type { Diagnostic, DocNode, EditValue, NodeKind, ScalarValue, ValueType } from './types.js';
import { NodeRegistry, scalarTypeOf } from './node.js';
import { finishParse, now, type DocBackend } from './backend.js';
import { LineIndex } from './lineIndex.js';

/** Сообщения об ошибках jsonc-parser по кодам. */
const ERROR_MESSAGES: Record<number, string> = {
  1: 'Invalid symbol',
  2: 'Invalid number format',
  3: 'Property name expected',
  4: 'Value expected',
  5: 'Colon expected',
  6: 'Comma or close back-quote expected',
  7: 'Comma or close brace expected',
  8: 'Comma or close bracket expected',
  9: 'End of file expected',
  10: 'Invalid comment',
  11: 'Unresolved end comment',
  12: 'Unexpected end of comment',
  13: 'Unexpected end of string',
  14: 'Unexpected end of number',
  15: 'Invalid Unicode',
  16: 'Invalid escape character',
  17: 'Invalid character',
};

function toKind(type: string): NodeKind {
  return type === 'object' ? 'object' : type === 'array' ? 'array' : 'value';
}

/** Строка в двойных кавычках; без обратных слешей снимает кавычки без JSON.parse. */
function unquote(raw: string): string {
  if (raw.length >= 2 && raw.charCodeAt(0) === 34 && raw.charCodeAt(raw.length - 1) === 34 && !raw.includes('\\')) {
    return raw.slice(1, -1);
  }
  try {
    return JSON.parse(raw) as string;
  } catch {
    return raw;
  }
}

function readScalar(node: JsonNode, text: string): ScalarValue {
  const raw = text.slice(node.offset, node.offset + node.length);
  switch (node.type) {
    case 'string':
      return unquote(raw);
    case 'number':
      return Number(raw);
    case 'boolean':
      return raw === 'true';
    case 'null':
      return null;
    default:
      return raw;
  }
}

function readKey(keyNode: JsonNode, text: string): string {
  const raw = text.slice(keyNode.offset, keyNode.offset + keyNode.length);
  return raw.startsWith('"') ? unquote(raw) : raw;
}

/** Максимальная глубина вложенности узлов (1000 уровней). */
const MAX_DEPTH = 1000;

/** JSON и JSONC: комментарии и висячие запятые допустимы; позиции узлов точны. */
export class JsonBackend implements DocBackend {
  readonly format = 'json' as const;
  private _maxDepthError: Diagnostic | null = null;

  parse(text: string): ReturnType<DocBackend['parse']> {
    const startedAt = now();
    const errors: ParseError[] = [];
    const tree = parseTree(text, errors, { disallowComments: false, allowTrailingComma: true });
    const diagnostics: Diagnostic[] = [];
    if (errors.length > 0) {
      const lines = new LineIndex(text);
      for (const err of errors) {
        const pos = lines.position(err.offset);
        diagnostics.push({
          severity: 'error',
          message: ERROR_MESSAGES[err.error] ?? 'Syntax error',
          line: pos.line,
          column: pos.column,
          offset: err.offset,
          length: Math.max(1, err.length),
        });
      }
    }
    this._maxDepthError = null;
    const registry = new NodeRegistry();
    const root = tree ? this.buildValue(registry, null, tree, null, text, 0) : null;
    if (this._maxDepthError) diagnostics.push(this._maxDepthError);
    return finishParse(this.format, registry, root, diagnostics, text, startedAt);
  }

  serializeValue(value: EditValue): string {
    if (value.kind === 'object') return '{}';
    if (value.kind === 'array') return '[]';
    const v = value.value;
    if (v === null) return 'null';
    if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'null';
    if (typeof v === 'boolean') return String(v);
    return JSON.stringify(String(v));
  }

  serializeKey(key: string): string {
    return JSON.stringify(key);
  }

  /** Узел-значение: корень или элемент массива. */
  private buildValue(
    registry: NodeRegistry,
    parent: DocNode | null,
    node: JsonNode,
    index: number | null,
    text: string,
    depth: number,
  ): DocNode {
    const start = node.offset;
    const end = start + node.length;
    const kind = toKind(node.type);
    const scalar = kind === 'value' ? readScalar(node, text) : null;
    const valueType: ValueType = kind === 'value' ? scalarTypeOf(scalar as ScalarValue) : kind;
    if (kind !== 'value' && depth >= MAX_DEPTH) {
      const lines = new LineIndex(text);
      const pos = lines.position(start);
      this._maxDepthError = {
        severity: 'error',
        message: `Nesting depth exceeds ${MAX_DEPTH}. The document is too deep to display in the table view.`,
        line: pos.line,
        column: pos.column,
        offset: start,
        length: end - start,
      };
    }
    const created = registry.create(parent, {
      key: null,
      index,
      kind,
      valueType,
      value: scalar,
      range: { start, valueStart: start, valueEnd: end, nodeEnd: end },
    });
    if (kind !== 'value' && depth < MAX_DEPTH) this.fill(registry, created, node, text, depth + 1);
    return created;
  }

  /** Дети объекта или массива. */
  private fill(registry: NodeRegistry, owner: DocNode, node: JsonNode, text: string, depth: number): void {
    const children = node.children;
    if (!children) return;
    if (node.type === 'object') {
      for (let i = 0; i < children.length; i++) {
        const child = children[i];
        if (child.type !== 'property') continue;
        const keyNode = child.children?.[0];
        const valueNode = child.children?.[1];
        if (!keyNode || !valueNode) continue;
        const valueStart = valueNode.offset;
        const valueEnd = valueStart + valueNode.length;
        const kind = toKind(valueNode.type);
        const scalar = kind === 'value' ? readScalar(valueNode, text) : null;
        const member = registry.create(owner, {
          key: readKey(keyNode, text),
          index: i,
          kind,
          valueType: kind === 'value' ? scalarTypeOf(scalar as ScalarValue) : kind,
          value: scalar,
          range: {
            start: keyNode.offset,
            valueStart,
            valueEnd,
            nodeEnd: valueEnd,
            keyStart: keyNode.offset,
            keyEnd: keyNode.offset + keyNode.length,
          },
        });
        if (kind !== 'value' && depth < MAX_DEPTH) this.fill(registry, member, valueNode, text, depth);
      }
    } else if (node.type === 'array') {
      for (let i = 0; i < children.length; i++) {
        this.buildValue(registry, owner, children[i], i, text, depth + 1);
      }
    }
  }
}
