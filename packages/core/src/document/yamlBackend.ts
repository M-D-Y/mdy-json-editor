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

import { isAlias, isMap, isScalar, isSeq, parseDocument, stringify as yamlStringify } from 'yaml';
import type { Alias, Document, ParsedNode, Range } from 'yaml';
import type { Diagnostic, DocNode, EditValue, NodeMeta, ScalarValue } from './types.js';
import { NodeRegistry, scalarTypeOf } from './node.js';
import { finishParse, now, type DocBackend } from './backend.js';
import { LineIndex } from './lineIndex.js';

interface ChildSpec {
  key: string | null;
  index: number | null;
  keyRange?: Range;
  meta?: NodeMeta;
  readonly?: boolean;
}

type AnyNode = ParsedNode | Alias;

function toScalarValue(raw: unknown): ScalarValue {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'bigint') return Number(raw);
  if (typeof raw === 'number' || typeof raw === 'boolean' || typeof raw === 'string') return raw;
  return String(raw);
}

function joinComments(parts: (string | null | undefined)[]): string | undefined {
  const text = parts.filter((p): p is string => typeof p === 'string' && p.trim() !== '').join('\n');
  return text === '' ? undefined : text;
}

/** Первая строка сообщения без добавленного парсером указания позиции. */
function cleanMessage(message: string): string {
  return message.split('\n')[0].replace(/\s+at line \d+, column \d+:?$/, '').trim();
}

function markReadonly(node: DocNode): void {
  node.readonly = true;
  node.children.forEach(markReadonly);
}

/** Максимальная глубина вложенности узлов (1000 уровней). */
const MAX_DEPTH = 1000;

/** YAML: диапазоны узлов и комментарии берутся из yaml; правки выполняются по диапазонам. */
export class YamlBackend implements DocBackend {
  readonly format = 'yaml' as const;
  private _maxDepthError: Diagnostic | null = null;
  private _lastText = '';

  parse(text: string): ReturnType<DocBackend['parse']> {
    const startedAt = now();
    const lines = new LineIndex(text);
    const diagnostics: Diagnostic[] = [];
    let contents: ParsedNode | null = null;
    let doc: Document.Parsed | null = null;
    try {
      doc = parseDocument(text, { uniqueKeys: false });
      contents = doc.contents as ParsedNode | null;
      for (const issue of [...doc.errors, ...doc.warnings]) {
        const offset = issue.pos?.[0] ?? 0;
        const pos = lines.position(offset);
        diagnostics.push({
          severity: issue.name.endsWith('Warning') ? 'warning' : 'error',
          message: cleanMessage(issue.message),
          line: pos.line,
          column: pos.column,
          offset,
          length: Math.max(1, (issue.pos?.[1] ?? offset + 1) - offset),
        });
      }
    } catch (e) {
      diagnostics.push({
        severity: 'error',
        message: e instanceof Error ? cleanMessage(e.message) : String(e),
        line: 1,
        column: 1,
        offset: 0,
        length: 1,
      });
    }
    this._lastText = text;
    this._maxDepthError = null;
    const registry = new NodeRegistry();
    const root = contents && doc ? this.build(registry, null, contents, { key: null, index: null }, doc, new Set(), 0) : null;
    if (this._maxDepthError) diagnostics.push(this._maxDepthError);
    return finishParse(this.format, registry, root, diagnostics, text, startedAt);
  }

  serializeValue(value: EditValue): string {
    if (value.kind === 'object') return '{}';
    if (value.kind === 'array') return '[]';
    const v = value.value;
    if (v === null) return 'null';
    if (typeof v === 'number') {
      if (Number.isNaN(v)) return '.nan';
      if (v === Infinity) return '.inf';
      if (v === -Infinity) return '-.inf';
      return String(v);
    }
    if (typeof v === 'boolean') return String(v);
    return serializeString(String(v));
  }

  serializeKey(key: string): string {
    return yamlStringify(key, { lineWidth: 0 }).replace(/\n$/, '');
  }

  private build(
    registry: NodeRegistry,
    parent: DocNode | null,
    value: AnyNode,
    spec: ChildSpec,
    doc: Document.Parsed,
    guard: Set<ParsedNode>,
    depth: number,
  ): DocNode | null {
    const r = value.range;
    const vr = r ?? [0, 0, 0];
    const range = {
      start: spec.keyRange ? spec.keyRange[0] : vr[0],
      valueStart: vr[0],
      valueEnd: vr[1],
      nodeEnd: vr[2],
      keyStart: spec.keyRange?.[0],
      keyEnd: spec.keyRange?.[1],
    };
    const meta: NodeMeta = { ...spec.meta };
    meta.anchor = (value as ParsedNode).anchor || undefined;

    // Алиас: показывается содержимым цели, только для чтения.
    if (isAlias(value)) {
      let target: ParsedNode | null = null;
      try {
        target = value.resolve(doc) as ParsedNode | null;
      } catch {
        target = null;
      }
      const aliasName = `*${value.source}`;
      if (!target || guard.has(target)) {
        return registry.create(parent, {
          key: spec.key,
          index: spec.index,
          kind: 'value',
          valueType: 'string',
          value: aliasName,
          range,
          meta: { ...meta, alias: value.source },
          readonly: true,
        });
      }
      const nextGuard = new Set(guard);
      nextGuard.add(target);
      const node = this.build(registry, parent, target, spec, doc, nextGuard, depth);
      if (!node) return null;
      node.meta = {
        ...node.meta,
        alias: value.source,
        commentBefore: joinComments([value.commentBefore, node.meta.commentBefore]),
        comment: value.comment ?? node.meta.comment,
      };
      node.range = { ...node.range, start: range.start, valueStart: vr[0], valueEnd: vr[1], nodeEnd: vr[2] };
      markReadonly(node);
      return node;
    }

    if (isMap(value)) {
      if (depth >= MAX_DEPTH) {
        const r2 = value.range ?? [0, 0, 0];
        const lines = new LineIndex(this._lastText ?? '');
        const pos = lines.position(r2[0]);
        this._maxDepthError = {
          severity: 'error',
          message: `Nesting depth exceeds ${MAX_DEPTH}. The document is too deep to display in the table view.`,
          line: pos.line,
          column: pos.column,
          offset: r2[0],
          length: Math.max(1, r2[1] - r2[0]),
        };
      }
      meta.flow = value.flow ? true : undefined;
      const node = registry.create(parent, {
        key: spec.key,
        index: spec.index,
        kind: 'object',
        valueType: 'object',
        value: null,
        range,
        meta,
        readonly: spec.readonly,
      });
      value.items.forEach((pair, i) => {
        const keyNode = pair.key as AnyNode | null;
        const pairComments = pair as unknown as { commentBefore?: string | null; comment?: string | null };
        const keyRange = keyNode?.range ?? undefined;
        let keyName: string;
        let readonly = false;
        if (isScalar(keyNode)) {
          keyName = String(keyNode.value);
          readonly = keyName === '<<';
        } else {
          keyName = '?';
          readonly = true;
        }
        const itemValue = pair.value as AnyNode | null;
        if (!itemValue || !keyNode) return;
        const childMeta: NodeMeta = {
          commentBefore: joinComments([pairComments.commentBefore, keyNode?.commentBefore, keyNode?.comment, itemValue?.commentBefore]),
          comment: pairComments.comment ?? itemValue?.comment ?? undefined,
          merge: readonly && keyName === '<<' ? true : undefined,
        };
        if (depth < MAX_DEPTH) {
          this.build(
            registry,
            node,
            itemValue ?? keyNode,
            { key: keyName, index: i, keyRange, meta: childMeta, readonly },
            doc,
            guard,
            depth + 1,
          );
        }
      });
      return node;
    }

    if (isSeq(value)) {
      if (depth >= MAX_DEPTH) {
        const r2 = value.range ?? [0, 0, 0];
        const lines = new LineIndex(this._lastText ?? '');
        const pos = lines.position(r2[0]);
        this._maxDepthError = {
          severity: 'error',
          message: `Nesting depth exceeds ${MAX_DEPTH}. The document is too deep to display in the table view.`,
          line: pos.line,
          column: pos.column,
          offset: r2[0],
          length: Math.max(1, r2[1] - r2[0]),
        };
      }
      meta.flow = value.flow ? true : undefined;
      const node = registry.create(parent, {
        key: spec.key,
        index: spec.index,
        kind: 'array',
        valueType: 'array',
        value: null,
        range,
        meta,
        readonly: spec.readonly,
      });
      value.items.forEach((item, i) => {
        if (depth >= MAX_DEPTH) return;
        const itemNode = item as AnyNode;
        const itemMeta: NodeMeta = {
          commentBefore: joinComments([itemNode.commentBefore]),
          comment: itemNode.comment ?? undefined,
        };
        this.build(registry, node, itemNode, { key: null, index: i, meta: itemMeta }, doc, guard, depth + 1);
      });
      return node;
    }

    const raw = isScalar(value) ? toScalarValue(value.value) : null;
    const anchor = (value as ParsedNode).anchor || undefined;
    const explicitTag = (value as ParsedNode).tag;
    const tag = explicitTag && !isDefaultTag(explicitTag, raw) ? explicitTag : undefined;
    const scalar = registry.create(parent, {
      key: spec.key,
      index: spec.index,
      kind: 'value',
      valueType: scalarTypeOf(raw),
      value: raw,
      range,
      meta: { ...meta, anchor, tag },
      readonly: spec.readonly,
    });
    return scalar;
  }
}

function isDefaultTag(tag: string, value: ScalarValue): boolean {
  const prefix = 'tag:yaml.org,2002:';
  if (!tag.startsWith(prefix)) return false;
  const name = tag.slice(prefix.length);
  if (value === null) return name === 'null';
  if (typeof value === 'boolean') return name === 'bool';
  if (typeof value === 'number') return name === 'int' || name === 'float';
  return name === 'str';
}

/** Строки с переводами записываются в двойных кавычках: это корректный YAML без учёта отступов. */
function serializeString(s: string): string {
  if (s.includes('\n')) return JSON.stringify(s);
  return yamlStringify(s, { lineWidth: 0 }).replace(/\n$/, '');
}
