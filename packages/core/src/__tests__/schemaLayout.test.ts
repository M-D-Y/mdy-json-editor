// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { describe, expect, it } from '@jest/globals';
import { createEditor } from '../editor/index.js';
import { buildSchemaGraph } from '../editor/schemaGraph.js';
import { contains, layoutSchemaGraph, overlaps } from '../editor/schemaLayout.js';

const SCHEMA = JSON.stringify({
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
    dictionaryGroups: {
      type: 'array',
      uniqueItems: true,
      items: {
        type: 'object',
        properties: {
          roles: {
            type: 'object',
            properties: {
              administrators: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' } } } },
              accountants: { type: 'string' },
              employees: { type: 'string' },
            },
          },
        },
      },
    },
  },
});

function build() {
  const editor = createEditor({ text: SCHEMA });
  return buildSchemaGraph(editor.getRows()[0] ?? null, editor.documentKind.kind);
}

describe('layoutSchemaGraph', () => {
  it('lays nodes out left to right by depth', () => {
    const layout = layoutSchemaGraph(build());
    expect(layout.nodes.length).toBeGreaterThan(0);
    // Поток слева направо: каждый ребёнок стоит правее своего родителя.
    const graph = build();
    const byId = new Map(layout.nodes.map(n => [n.id, n]));
    const groups = new Map(layout.groups.map(g => [g.id, g]));
    for (const edge of graph.edges) {
      const from = byId.get(edge.from)?.x ?? groups.get(edge.from)?.x;
      const to = byId.get(edge.to)?.x ?? groups.get(edge.to)?.x;
      if (from === undefined || to === undefined) continue;
      expect(to).toBeGreaterThan(from);
    }
    const deepest = Math.max(...layout.nodes.map(n => n.depth));
    expect(deepest).toBeGreaterThan(2);
    expect(layout.width).toBeGreaterThan(0);
  });

  it('does not overlap sibling nodes', () => {
    const layout = layoutSchemaGraph(build());
    const leaves = layout.nodes.filter(n => !layout.groups.some(g => g.id === n.id));
    for (let i = 0; i < leaves.length; i++) {
      for (let j = i + 1; j < leaves.length; j++) {
        expect(overlaps(leaves[i], leaves[j])).toBe(false);
      }
    }
  });

  it('groups contain their children', () => {
    const layout = layoutSchemaGraph(build());
    const graph = build();
    for (const group of layout.groups) {
      const node = graph.nodes.find(n => n.id === group.id)!;
      for (const childId of node.children) {
        const child = layout.nodes.find(n => n.id === childId);
        if (child) expect(contains(group, child)).toBe(true);
      }
    }
  });

  it('does not overlap sibling groups', () => {
    const layout = layoutSchemaGraph(build());
    for (let i = 0; i < layout.groups.length; i++) {
      for (let j = i + 1; j < layout.groups.length; j++) {
        const a = layout.groups[i];
        const b = layout.groups[j];
        // Группы разных колонок или вложенные — допустимо; одного уровня и колонки — нет.
        if (a.depth !== b.depth) continue;
        expect(overlaps(a, b)).toBe(false);
      }
    }
  });

  it('hides children of a collapsed group', () => {
    const graph = build();
    const layout = layoutSchemaGraph(graph);
    const group = layout.groups[0];
    const collapsed = layoutSchemaGraph(graph, { collapsed: new Set([group.id]) });
    const node = graph.nodes.find(n => n.id === group.id)!;
    for (const childId of node.children) {
      expect(collapsed.nodes.some(n => n.id === childId)).toBe(false);
    }
    expect(collapsed.nodes.length).toBeLessThan(layout.nodes.length);
  });

  it('produces orthogonal edges between placed nodes', () => {
    const layout = layoutSchemaGraph(build());
    expect(layout.edges.length).toBeGreaterThan(0);
    for (const edge of layout.edges) {
      expect(edge.points.length).toBe(4);
      // Горизонталь → вертикаль → горизонталь.
      expect(edge.points[0].y).toBe(edge.points[1].y);
      expect(edge.points[1].x).toBe(edge.points[2].x);
      expect(edge.points[2].y).toBe(edge.points[3].y);
    }
  });

  it('returns an empty layout for a data document', () => {
    const editor = createEditor({ text: '{"a": 1}' });
    const layout = layoutSchemaGraph(buildSchemaGraph(editor.getRows()[0] ?? null, editor.documentKind.kind));
    expect(layout.nodes).toEqual([]);
    expect(layout.width).toBe(0);
  });
});
