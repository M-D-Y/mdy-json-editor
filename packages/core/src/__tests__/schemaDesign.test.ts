// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// Тесты графа и раскладки для Design View (стабильные ключи, контейнеры,
// определения, внешние ссылки, настройки отображения, плейсхолдеры).

import { describe, expect, it } from 'vitest';
import { createEditor, type DocNode } from '../editor/index.js';
import { buildSchemaGraph, constraintsOf, type SchemaGraph } from '../editor/schemaGraph.js';
import {
  contains,
  layoutSchemaGraph,
  normalizeDisplaySettings,
  overlaps,
  schemaCardLayout,
} from '../editor/schemaLayout.js';

const DRAFT7 = 'http://json-schema.org/draft-07/schema#';

function graphOf(schema: object, kind: 'json-schema' | 'data' = 'json-schema'): SchemaGraph {
  const editor = createEditor({ text: JSON.stringify({ $schema: DRAFT7, ...schema }) });
  return buildSchemaGraph(editor.getRows()[0] ?? null, kind);
}

const byName = (graph: SchemaGraph, name: string) => graph.nodes.find(node => node.name === name);

describe('schema graph for Design View', () => {
  it('turns empty object and array schemas into containers with stable keys', () => {
    const graph = graphOf({
      type: 'object',
      required: ['emptyObj'],
      properties: {
        emptyObj: { type: 'object' },
        emptyArr: { type: 'array' },
      },
    });
    const root = graph.nodes.find(node => node.isRoot)!;
    expect(root.kind).toBe('group');
    expect(root.isObject).toBe(true);
    expect(root.key).toBe(root.docId);
    const emptyObj = byName(graph, 'emptyObj')!;
    expect(emptyObj.kind).toBe('group');
    expect(emptyObj.container).toBe('object');
    expect(emptyObj.isObject).toBe(true);
    expect(emptyObj.children).toEqual([]);
    expect(emptyObj.required).toBe(true);
    expect(emptyObj.isProperty).toBe(true);
    expect(emptyObj.key).toBe(emptyObj.docId);
    const emptyArr = byName(graph, 'emptyArr')!;
    expect(emptyArr.kind).toBe('group');
    expect(emptyArr.isArray).toBe(true);
    expect(emptyArr.container).toBe('array');
    expect(emptyArr.hasItems).toBe(false);
    expect(emptyArr.required).toBe(false);
  });

  it('includes definitions, $defs and resourceDefinitions in the graph and overview list', () => {
    const graph = graphOf({
      type: 'object',
      properties: { pet: { $ref: '#/definitions/Pet' } },
      definitions: { Pet: { type: 'object', properties: { name: { type: 'string' } } }, Unused: { type: 'string' } },
      $defs: { Extra: { type: 'object' } },
      resourceDefinitions: { Resource: { type: 'object' } },
    });
    const names = graph.definitions.map(item => item.name);
    expect(names).toEqual(expect.arrayContaining(['Pet', 'Unused', 'Extra', 'Resource']));
    expect(graph.definitions.find(item => item.name === 'Unused')?.keyword).toBe('definitions');
    expect(graph.definitions.find(item => item.name === 'Extra')?.keyword).toBe('$defs');
    expect(graph.definitions.find(item => item.name === 'Resource')?.keyword).toBe('resourceDefinitions');
    // Нерасширенные определения становятся отдельными корнями, а Pet уже раскрыт по ссылке.
    const rootNames = graph.roots.map(id => graph.nodes.find(node => node.id === id)?.name);
    expect(rootNames).toContain('Unused');
    expect(rootNames).toContain('Extra');
    expect(rootNames).toContain('Resource');
    expect(rootNames).not.toContain('Pet');
    expect(graph.nodes.some(node => node.name === 'Unused' && node.isDefinition)).toBe(true);
    expect(byName(graph, 'pet')?.ref).toBe('#/definitions/Pet');
    expect(byName(graph, 'pet')?.refTarget).toBeTruthy();
    expect(graph.warnings.filter(w => w.includes('Unresolved'))).toEqual([]);
  });

  it('resolves external $ref through the injected resolver and marks external nodes', () => {
    const externalText = JSON.stringify({
      $schema: DRAFT7,
      type: 'object',
      definitions: { Address: { type: 'object', properties: { city: { type: 'string' } } } },
    });
    const externalEditor = createEditor({ text: externalText });
    const externalRoot = externalEditor.getRows()[0]! as DocNode;
    const externalIds = new Set<string>();
    const collect = (node: DocNode): void => {
      externalIds.add(node.id);
      node.children.forEach(collect);
    };
    collect(externalRoot);
    const mainEditor = createEditor({
      text: JSON.stringify({
        $schema: DRAFT7,
        type: 'object',
        properties: { address: { $ref: 'common.json#/definitions/Address' } },
      }),
    });
    const graph = buildSchemaGraph(mainEditor.getRows()[0]!, 'json-schema', {
      resolveExternal: ref => {
        const [file, fragment] = ref.split('#');
        if (file !== 'common.json' || !fragment) return null;
        let node: DocNode | null = externalRoot;
        for (const segment of fragment.replace(/^\//, '').split('/')) {
          node = node?.children.find(child => child.key === segment) ?? null;
        }
        return node;
      },
      externalSource: node => {
        let current: DocNode = node;
        while (current.parent) current = current.parent;
        return current === externalRoot ? 'common.json' : null;
      },
    });
    expect(graph.warnings.filter(w => w.includes('Unresolved'))).toEqual([]);
    const address = byName(graph, 'address')!;
    expect(address.kind).toBe('ref');
    expect(address.ref).toBe('common.json#/definitions/Address');
    const target = graph.nodes.find(node => node.id === address.refTarget)!;
    expect(target).toBeTruthy();
    expect(target.external).toBe('common.json');
    expect(target.key.startsWith('common.json::')).toBe(true);
    const city = byName(graph, 'city')!;
    expect(city.external).toBe('common.json');
    expect(city.key.startsWith('common.json::')).toBe(true);
    expect(byName(graph, 'address')?.external).toBeNull();
  });

  it('formats constraints by declared type and hides stale ones', () => {
    const editor = createEditor({
      text: JSON.stringify({
        $schema: DRAFT7,
        type: 'object',
        properties: {
          text: { type: 'string', minLength: 1, maxLength: 5, pattern: '^a' },
          num: { type: 'number', minimum: 1, exclusiveMaximum: 10, multipleOf: 2 },
          stale: { type: 'number', minLength: 1 },
          any: { minLength: 2 },
          flag: { type: 'boolean', minLength: 1 },
        },
      }),
    });
    const root = editor.getRows()[0]!;
    const prop = (key: string): DocNode => root.children.find(c => c.key === 'properties')!.children.find(c => c.key === key)!;
    expect(constraintsOf(prop('text'))).toEqual(['1 <= length', 'length <= 5', 'pattern: ^a']);
    expect(constraintsOf(prop('num'))).toEqual(['min 1', '< 10', 'multipleOf 2']);
    expect(constraintsOf(prop('stale'))).toEqual([]);
    expect(constraintsOf(prop('any'))).toEqual(['2 <= length']);
    expect(constraintsOf(prop('flag'))).toEqual([]);
  });
});

describe('schema layout options for Design View', () => {
  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'A long description that should wrap into several lines inside the card when descriptions are enabled' },
      tags: { type: 'array' },
      address: { type: 'object', properties: { city: { type: 'string' } } },
    },
  };

  it('lays out placeholders for object and array containers, respects placeholders=false', () => {
    const graph = graphOf(schema);
    const layout = layoutSchemaGraph(graph);
    const kinds = layout.placeholders.map(p => p.kind).sort();
    expect(kinds).toEqual(['items', 'property', 'property']);
    const root = graph.nodes.find(n => n.isRoot)!;
    expect(layout.placeholders.some(p => p.parentId === root.id)).toBe(true);
    const without = layoutSchemaGraph(graph, { placeholders: false });
    expect(without.placeholders).toEqual([]);
    // Группы по-прежнему содержат реальных детей.
    for (const group of without.groups) {
      const node = graph.nodes.find(n => n.id === group.id)!;
      for (const childId of node.children) {
        const child = without.nodes.find(n => n.id === childId);
        if (child) expect(contains(group, child)).toBe(true);
      }
    }
  });

  it('applies width limits, gaps and details toggling', () => {
    const graph = graphOf(schema);
    const wideGaps = layoutSchemaGraph(graph, { widths: { min: 120, max: 180 }, distances: { parentChild: 90, childChild: 50 } });
    const tightGaps = layoutSchemaGraph(graph, { widths: { min: 120, max: 180 }, distances: { parentChild: 12, childChild: 6 } });
    expect(wideGaps.width).toBeGreaterThan(tightGaps.width);
    expect(wideGaps.height).toBeGreaterThan(tightGaps.height);
    for (const node of wideGaps.nodes) {
      expect(node.width).toBeLessThanOrEqual(180);
      expect(node.width).toBeGreaterThanOrEqual(120);
    }
    const cards = layoutSchemaGraph(graph, { showDetails: false });
    const fullCards = layoutSchemaGraph(graph, { showDetails: true });
    const titleNode = graph.nodes.find(n => n.name === 'title')!;
    const compactTitle = cards.nodes.find(n => n.id === titleNode.id)!;
    const fullTitle = fullCards.nodes.find(n => n.id === titleNode.id)!;
    expect(compactTitle.height).toBeLessThan(fullTitle.height);
    const settings = normalizeDisplaySettings({ showDetails: false });
    expect(schemaCardLayout(titleNode, settings).typeLine).toBeNull();
    expect(schemaCardLayout(titleNode, settings).detailLines).toEqual([]);
  });

  it('wraps descriptions within the width limit and grows the card', () => {
    const graph = graphOf(schema);
    const title = graph.nodes.find(n => n.name === 'title')!;
    const settings = normalizeDisplaySettings({ descriptions: { show: true, limitWidth: 100 } });
    const card = schemaCardLayout(title, settings);
    expect(card.descriptionLines.length).toBeGreaterThan(1);
    expect(card.height).toBeGreaterThan(schemaCardLayout(title, normalizeDisplaySettings()).height);
    const layout = layoutSchemaGraph(graph, { descriptions: { show: true, limitWidth: 100 } });
    const laid = layout.nodes.find(n => n.id === title.id)!;
    expect(laid.height).toBe(card.height);
  });

  it('hides children and placeholders of a collapsed group', () => {
    const graph = graphOf(schema);
    const root = graph.nodes.find(n => n.isRoot)!;
    const expanded = layoutSchemaGraph(graph, { collapsed: new Set() });
    const collapsed = layoutSchemaGraph(graph, { collapsed: new Set([root.id]) });
    expect(collapsed.nodes.length).toBe(1);
    expect(expanded.nodes.length).toBeGreaterThan(1);
    expect(collapsed.placeholders).toEqual([]);
    expect(collapsed.nodes[0].collapsed).toBe(true);
  });

  it('keeps nodes and groups non-overlapping with custom widths and descriptions', () => {
    const graph = graphOf(schema);
    const layout = layoutSchemaGraph(graph, {
      widths: { min: 140, max: 260 },
      distances: { parentChild: 24, childChild: 10 },
      descriptions: { show: true, limitWidth: 180 },
    });
    for (let i = 0; i < layout.nodes.length; i++) {
      for (let j = i + 1; j < layout.nodes.length; j++) {
        if (layout.nodes[i].depth !== layout.nodes[j].depth) continue;
        expect(overlaps(layout.nodes[i], layout.nodes[j])).toBe(false);
      }
    }
    expect(layout.placeholders.length).toBeGreaterThan(0);
  });
});
