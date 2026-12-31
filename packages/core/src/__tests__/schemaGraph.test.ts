// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { describe, expect, it } from '@jest/globals';
import { createEditor } from '../editor/index.js';
import { buildSchemaGraph, cardinalityOf, constraintsOf, enumLabel } from '../editor/schemaGraph.js';

function graphOf(source: string) {
  const editor = createEditor({ text: source });
  const root = editor.getRows()[0] ?? null;
  return { graph: buildSchemaGraph(root, editor.documentKind.kind), editor };
}

const byName = (graph: ReturnType<typeof buildSchemaGraph>, name: string) => graph.nodes.find(n => n.name === name);

describe('buildSchemaGraph', () => {
  it('builds dictionaries → Items → Properties (US-1)', () => {
    const { graph } = graphOf(
      JSON.stringify({
        $schema: 'http://json-schema.org/draft-07/schema#',
        type: 'object',
        properties: {
          dictionaries: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string', enum: ['Roles Dictionary'] },
                description: { type: 'string' },
              },
            },
          },
        },
      }),
    );
    const dictionaries = byName(graph, 'dictionaries');
    expect(dictionaries).toBeTruthy();
    expect(dictionaries?.type).toBe('array');
    expect(dictionaries?.cardinality).toBe('[0]+');
    const items = graph.nodes.find(n => n.parent === dictionaries?.id && n.kind === 'group');
    expect(items?.name).toBe('[0]+');
    const name = byName(graph, 'name');
    expect(name?.enumValues).toEqual(['Roles Dictionary']);
    expect(enumLabel(name!.enumValues)).toBe('Roles Dictionary');
    expect(byName(graph, 'description')).toBeTruthy();
  });

  it('shows unique and [0]+ for administrators (US-2)', () => {
    const { graph } = graphOf(
      JSON.stringify({
        type: 'object',
        properties: {
          administrators: {
            type: 'array',
            uniqueItems: true,
            minItems: 1,
            items: {
              type: 'object',
              properties: { name: { type: 'string' }, enabled: { type: 'boolean', default: true } },
            },
          },
        },
      }),
    );
    const admins = byName(graph, 'administrators');
    expect(admins?.constraints).toContain('unique');
    expect(admins?.cardinality).toBe('[0]+');
    const enabled = byName(graph, 'enabled');
    expect(enabled?.defaultValue).toBe(true);
    expect(enabled?.hasDefault).toBe(true);
  });

  it('keeps a cyclic $ref as a distinguishable ref node (US-3)', () => {
    const { graph } = graphOf(
      JSON.stringify({
        $schema: 'http://json-schema.org/draft-07/schema#',
        $defs: {
          Node: {
            type: 'object',
            properties: {
              value: { type: 'string' },
              child: { $ref: '#/$defs/Node' },
            },
          },
        },
        type: 'object',
        properties: { root: { $ref: '#/$defs/Node' } },
      }),
    );
    const refs = graph.nodes.filter(n => n.kind === 'ref');
    expect(refs.length).toBeGreaterThan(0);
    // Ссылка на уже раскрытую схему ведёт к ней же и не дублирует поддерево.
    const ref = refs.find(n => n.ref === '#/$defs/Node');
    expect(ref?.refTarget).toBeTruthy();
    expect(graph.nodes.length).toBeLessThan(30);
  });

  it('reports an unresolved reference', () => {
    const { graph } = graphOf(JSON.stringify({ type: 'object', properties: { a: { $ref: '#/$defs/Missing' } } }));
    expect(graph.warnings.some(w => w.includes('Unresolved'))).toBe(true);
  });

  it('marks required properties', () => {
    const { graph } = graphOf(
      JSON.stringify({ type: 'object', required: ['id'], properties: { id: { type: 'string' }, note: { type: 'string' } } }),
    );
    expect(byName(graph, 'id')?.required).toBe(true);
    expect(byName(graph, 'note')?.required).toBe(false);
  });

  it('returns an empty graph for a data document', () => {
    const { graph } = graphOf('{"a": 1}');
    expect(graph.nodes).toEqual([]);
    expect(graph.roots).toEqual([]);
  });
});

describe('cardinalityOf', () => {
  const card = (schema: object) => {
    const editor = createEditor({ text: JSON.stringify(schema) });
    return cardinalityOf(editor.getRows()[0]!);
  };
  it('maps minItems and maxItems', () => {
    expect(card({ type: 'array' })).toBe('[0]+');
    expect(card({ type: 'array', minItems: 0, maxItems: 1 })).toBe('[0]');
    expect(card({ type: 'array', minItems: 1 })).toBe('[0]+');
    expect(card({ type: 'array', maxItems: 1 })).toBe('items <= 1');
    expect(card({ type: 'array', minItems: 2, maxItems: 2 })).toBe('2');
    expect(card({ type: 'array', minItems: 2, maxItems: 5 })).toBe('2..5');
  });
});

describe('constraintsOf', () => {
  it('collects unique and length constraints', () => {
    const editor = createEditor({ text: JSON.stringify({ type: 'array', uniqueItems: true, minItems: 1 }) });
    expect(constraintsOf(editor.getRows()[0]!)).toEqual(['unique', '1 <= items']);
  });
});
