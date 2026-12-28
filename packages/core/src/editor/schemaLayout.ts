// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// ─── Раскладка графа схемы (пакет add-schema-view) ───────────────────────────
// Поток слева направо: глубина узла задаёт колонку, листья занимают строки.
// Группа охватывает своих детей; узлы не пересекаются. Чистая функция без DOM.

import type { SchemaGraph, SchemaGraphNode } from './schemaGraph.js';

/** Размеры карточки узла. */
export const NODE_WIDTH = 200;
export const NODE_HEIGHT = 64;
/** Горизонтальный зазор между колонками (место для связей). */
export const COLUMN_GAP = 40;
/** Вертикальный зазор между соседними листьями. */
export const ROW_GAP = 20;
/** Отступ содержимого внутри группы. */
export const GROUP_PADDING = 12;
/** Отступ заголовка группы. */
export const GROUP_HEADER = 24;
/** Зазор между поддеревьями соседних групп. */
export const SUBTREE_GAP = 16;

/** Прямоугольник на плоскости. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Размещённый узел. */
export interface LaidOutNode extends Rect {
  id: string;
  depth: number;
  /** Свёрнута ли группа (дети скрыты). */
  collapsed: boolean;
}

/** Размещённая группа-контейнер. */
export interface LaidOutGroup extends Rect {
  id: string;
  depth: number;
}

/** Результат раскладки. */
export interface SchemaLayout {
  nodes: LaidOutNode[];
  groups: LaidOutGroup[];
  /** Видимые связи: от узла к узлу. */
  edges: { from: string; to: string; kind: string; points: { x: number; y: number }[] }[];
  width: number;
  height: number;
}

/** Параметры раскладки: свёрнутые группы скрывают детей. */
export interface LayoutOptions {
  collapsed?: ReadonlySet<string>;
}

/** Дети узла по графу. */
function childrenOf(graph: SchemaGraph, node: SchemaGraphNode): SchemaGraphNode[] {
  const byId = new Map(graph.nodes.map(n => [n.id, n]));
  return node.children.map(id => byId.get(id)).filter((n): n is SchemaGraphNode => Boolean(n));
}

/**
 * Раскладка графа: узлы по колонкам (глубина), листья — по строкам.
 * Группа получает прямоугольник, охватывающий её заголовок и всех детей.
 */
export function layoutSchemaGraph(graph: SchemaGraph, options: LayoutOptions = {}): SchemaLayout {
  const collapsed = options.collapsed ?? new Set<string>();
  const byId = new Map(graph.nodes.map(n => [n.id, n]));
  const laidNodes: LaidOutNode[] = [];
  const laidGroups: LaidOutGroup[] = [];
  const placed = new Map<string, LaidOutNode>();

  // Строки листьев: обход в глубину, каждый лист занимает следующую строку.
  let cursorY = 0;
  const rowOf = new Map<string, number>();
  const depthOf = new Map<string, number>();

  const walk = (node: SchemaGraphNode, depth: number): void => {
    depthOf.set(node.id, depth);
    const kids = node.isGroup && !collapsed.has(node.id) ? childrenOf(graph, node) : [];
    if (kids.length === 0) {
      rowOf.set(node.id, cursorY);
      cursorY += NODE_HEIGHT + ROW_GAP;
      return;
    }
    // Рамка группы поднимается над первым ребёнком — резервируем это место заранее.
    cursorY += GROUP_HEADER + GROUP_PADDING;
    for (const kid of kids) walk(kid, depth + 1);
    cursorY += GROUP_PADDING + SUBTREE_GAP;
  };
  for (const rootId of graph.roots) {
    const root = byId.get(rootId);
    if (root) walk(root, 0);
  }

  // Ширина поддерева: карточка либо рамка группы вокруг детей.
  // Считается заранее, чтобы x не зависел от порядка обхода.
  const spanOf = new Map<string, number>();
  const measure = (node: SchemaGraphNode): number => {
    const kids = node.isGroup && !collapsed.has(node.id) ? childrenOf(graph, node) : [];
    const width = kids.length === 0 ? NODE_WIDTH : Math.max(...kids.map(measure)) + GROUP_PADDING;
    spanOf.set(node.id, width);
    return width;
  };
  for (const rootId of graph.roots) {
    const root = byId.get(rootId);
    if (root) measure(root);
  }

  // Колонка — по ширине самого широкого поддерева на этой глубине.
  const columnWidth = new Map<number, number>();
  for (const node of graph.nodes) {
    const depth = depthOf.get(node.id);
    if (depth === undefined) continue;
    columnWidth.set(depth, Math.max(columnWidth.get(depth) ?? 0, spanOf.get(node.id) ?? NODE_WIDTH));
  }
  const columnX = new Map<number, number>();
  let x = 0;
  const maxDepth = Math.max(0, ...Array.from(columnWidth.keys()));
  for (let depth = 0; depth <= maxDepth; depth++) {
    columnX.set(depth, x);
    x += (columnWidth.get(depth) ?? NODE_WIDTH) + COLUMN_GAP;
  }
  const xOf = (depth: number): number => columnX.get(depth) ?? 0;

  const place = (node: SchemaGraphNode): { top: number; bottom: number } => {
    const depth = depthOf.get(node.id) ?? 0;
    const kids = node.isGroup && !collapsed.has(node.id) ? childrenOf(graph, node) : [];
    // Свёрнутая группа показывается обычной карточкой: её видно и можно развернуть обратно.
    if (kids.length === 0) {
      const row = rowOf.get(node.id) ?? 0;
      const laid: LaidOutNode = {
        id: node.id,
        x: xOf(depth),
        y: row,
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        depth,
        collapsed: node.isGroup && collapsed.has(node.id),
      };
      laidNodes.push(laid);
      placed.set(node.id, laid);
      return { top: row, bottom: row + NODE_HEIGHT };
    }

    let top = Number.POSITIVE_INFINITY;
    let bottom = Number.NEGATIVE_INFINITY;
    for (const kid of kids) {
      const span = place(kid);
      top = Math.min(top, span.top);
      bottom = Math.max(bottom, span.bottom);
    }

    // Группа: рамка вокруг заголовка и детей.
    const groupX = xOf(depth);
    const groupTop = top - GROUP_HEADER - GROUP_PADDING;
    const groupBottom = bottom + GROUP_PADDING;
    const childRight = Math.max(...kids.map(k => (placed.get(k.id)?.x ?? groupX) + NODE_WIDTH));
    const groupWidth = Math.max(childRight - groupX + GROUP_PADDING, NODE_WIDTH + GROUP_PADDING);
    laidGroups.push({
      id: node.id,
      x: groupX,
      y: groupTop,
      width: groupWidth,
      height: groupBottom - groupTop,
      depth,
    });
    // Узел группы — карточка в её верхнем левом углу; связи идут от неё.
    // В laidNodes не попадает: рамка группы уже показывает её имя и тип.
    placed.set(node.id, {
      id: node.id,
      x: groupX,
      y: groupTop,
      width: Math.min(NODE_WIDTH, groupWidth),
      height: GROUP_HEADER,
      depth,
      collapsed: false,
    });
    return { top: groupTop, bottom: groupBottom };
  };

  for (const rootId of graph.roots) {
    const root = byId.get(rootId);
    if (root) place(root);
  }

  // Связи: от правого края родителя к левому краю ребёнка, ортогональная ломаная.
  const edges: SchemaLayout['edges'] = [];
  for (const edge of graph.edges) {
    const from = placed.get(edge.from);
    const to = placed.get(edge.to);
    if (!from || !to) continue;
    const x1 = from.x + from.width;
    const y1 = from.y + from.height / 2;
    const x2 = to.x;
    const y2 = to.y + to.height / 2;
    const midX = x1 + (x2 - x1) / 2;
    edges.push({
      from: edge.from,
      to: edge.to,
      kind: edge.kind,
      points: [
        { x: x1, y: y1 },
        { x: midX, y: y1 },
        { x: midX, y: y2 },
        { x: x2, y: y2 },
      ],
    });
  }

  const width = Math.max(0, ...laidNodes.map(n => n.x + n.width), ...laidGroups.map(g => g.x + g.width));
  const height = Math.max(0, ...laidNodes.map(n => n.y + n.height), ...laidGroups.map(g => g.y + g.height));
  return { nodes: laidNodes, groups: laidGroups, edges, width, height };
}

/** Пересекаются ли два прямоугольника (для тестов и проверки раскладки). */
export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** Прямоугольник охватывает другой. */
export function contains(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}
