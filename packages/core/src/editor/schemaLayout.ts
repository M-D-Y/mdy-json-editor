// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// ─── Раскладка графа схемы (пакет add-schema-view) ───────────────────────────
// Поток слева направо: узел стоит в своей колонке, дети раскладываются сеткой
// (несколько в ряд) — высокие группы не растягивают диаграмму в длинную колонку.
// Группа охватывает своих детей; узлы и рамки не пересекаются. Без DOM.

import type { SchemaGraph, SchemaGraphNode } from './schemaGraph.js';

/** Размеры карточки узла. */
export const NODE_WIDTH = 200;
export const NODE_HEIGHT = 64;
/** Горизонтальный зазор между колонками (место для связей). */
export const COLUMN_GAP = 40;
/** Вертикальный зазор между соседними карточками. */
export const ROW_GAP = 20;
/** Отступ содержимого внутри группы. */
export const GROUP_PADDING = 12;
/** Отступ заголовка группы. */
export const GROUP_HEADER = 24;
/** Зазор между поддеревьями соседних групп. */
export const SUBTREE_GAP = 16;
/** Сколько карточек в ряду у группы: держит диаграмму компактной. */
export const GRID_COLUMNS = 4;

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
  /** Видимые связи: от узла к узлу, ортогональные ломаные. */
  edges: { from: string; to: string; kind: string; points: { x: number; y: number }[] }[];
  width: number;
  height: number;
}

/** Параметры раскладки: свёрнутые группы скрывают детей. */
export interface LayoutOptions {
  collapsed?: ReadonlySet<string>;
}

/** Дети узла по рёбрам: у ref-узла цель связи тоже ребёнок. */
function childrenOf(graph: SchemaGraph, node: SchemaGraphNode, byId: Map<string, SchemaGraphNode>): SchemaGraphNode[] {
  const ids = new Set(node.children);
  for (const edge of graph.edges) if (edge.from === node.id) ids.add(edge.to);
  return [...ids].map(id => byId.get(id)).filter((n): n is SchemaGraphNode => Boolean(n));
}

/** Итоговый размер поддерева: ширина и высота вместе с рамками групп. */
interface Size {
  width: number;
  height: number;
}

/**
 * Раскладка графа: дерево слева направо, дети группы — сеткой по GRID_COLUMNS.
 * Каждый узел попадает ровно на своё место; группы охватывают детей.
 */
export function layoutSchemaGraph(graph: SchemaGraph, options: LayoutOptions = {}): SchemaLayout {
  const collapsed = options.collapsed ?? new Set<string>();
  const byId = new Map(graph.nodes.map(n => [n.id, n]));
  const laidNodes: LaidOutNode[] = [];
  const laidGroups: LaidOutGroup[] = [];
  const placed = new Map<string, LaidOutNode>();

  // Размер каждого поддерева считается заранее, чтобы родитель знал своё место.
  const sizes = new Map<string, Size>();
  const kidsOf = (node: SchemaGraphNode): SchemaGraphNode[] =>
    collapsed.has(node.id) ? [] : childrenOf(graph, node, byId);

  const measure = (node: SchemaGraphNode): Size => {
    const kids = kidsOf(node);
    if (kids.length === 0) {
      const size = { width: NODE_WIDTH, height: NODE_HEIGHT };
      sizes.set(node.id, size);
      return size;
    }
    const columns = Math.min(GRID_COLUMNS, Math.max(1, Math.ceil(Math.sqrt(kids.length))));
    const childSizes = kids.map(measure);
    const rows: Size[][] = [];
    for (let i = 0; i < childSizes.length; i += columns) rows.push(childSizes.slice(i, i + columns));
    const columnWidths = Array.from({ length: columns }, (_, c) =>
      Math.max(0, ...rows.map(row => row[c]?.width ?? 0)),
    );
    const rowHeights = rows.map(row => Math.max(...row.map(cell => cell.height)));
    const width =
      Math.max(
        NODE_WIDTH,
        columnWidths.reduce((sum, w) => sum + w, 0) + COLUMN_GAP * (columns - 1),
      ) +
      GROUP_PADDING * 2;
    const height =
      GROUP_HEADER + GROUP_PADDING + rowHeights.reduce((sum, h) => sum + h, 0) + ROW_GAP * Math.max(0, rows.length - 1) + GROUP_PADDING;
    const size = { width, height };
    sizes.set(node.id, size);
    return size;
  };
  for (const rootId of graph.roots) {
    const root = byId.get(rootId);
    if (root) measure(root);
  }

  // Колонка узла — суммарная ширина поддеревьев слева, чтобы корни не наезжали.
  const place = (node: SchemaGraphNode, left: number, top: number): void => {
    const size = sizes.get(node.id) ?? { width: NODE_WIDTH, height: NODE_HEIGHT };
    const kids = kidsOf(node);

    // Свёрнутая группа и лист — обычная карточка.
    if (kids.length === 0) {
      const laid: LaidOutNode = {
        id: node.id,
        x: left,
        y: top,
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        depth: 0,
        collapsed: node.isGroup && collapsed.has(node.id),
      };
      laidNodes.push(laid);
      placed.set(node.id, laid);
      return;
    }

    const frameLeft = left;
    const frameTop = top;
    laidGroups.push({ id: node.id, x: frameLeft, y: frameTop, width: size.width, height: size.height, depth: 0 });

    // Узел группы — её заголовок: связи идут от него.
    placed.set(node.id, {
      id: node.id,
      x: frameLeft,
      y: frameTop,
      width: Math.min(NODE_WIDTH, size.width),
      height: GROUP_HEADER,
      depth: 0,
      collapsed: false,
    });

    // Дети сеткой: колонки выравниваются по самой широкой карточке ряда.
    const columns = Math.min(GRID_COLUMNS, Math.max(1, Math.ceil(Math.sqrt(kids.length))));
    const childSizes = kids.map(kid => sizes.get(kid.id) ?? { width: NODE_WIDTH, height: NODE_HEIGHT });
    const rows: number[][] = [];
    for (let i = 0; i < kids.length; i += columns) rows.push(kids.map((_, j) => j).slice(i, i + columns));
    const columnWidths = Array.from({ length: columns }, (_, c) =>
      Math.max(0, ...rows.map(row => (row[c] !== undefined ? childSizes[row[c]].width : 0))),
    );

    let y = frameTop + GROUP_HEADER;
    for (const row of rows) {
      let x = frameLeft + GROUP_PADDING;
      let rowHeight = 0;
      for (const index of row) {
        const kid = kids[index];
        place(kid, x, y);
        rowHeight = Math.max(rowHeight, childSizes[index].height);
        x += columnWidths[row.indexOf(index)] + COLUMN_GAP;
      }
      y += rowHeight + ROW_GAP;
    }
  };

  // Корни идут друг под другом с отступом.
  let top = 0;
  for (const rootId of graph.roots) {
    const root = byId.get(rootId);
    if (!root) continue;
    place(root, 0, top);
    top += (sizes.get(root.id) ?? { height: NODE_HEIGHT }).height + SUBTREE_GAP;
  }

  // Глубина — для оформления: считается по вложенности от корня.
  const depthOf = new Map<string, number>();
  const markDepth = (node: SchemaGraphNode, depth: number): void => {
    depthOf.set(node.id, depth);
    for (const kid of kidsOf(node)) markDepth(kid, depth + 1);
  };
  for (const rootId of graph.roots) {
    const root = byId.get(rootId);
    if (root) markDepth(root, 0);
  }
  for (const node of laidNodes) node.depth = depthOf.get(node.id) ?? 0;
  for (const group of laidGroups) group.depth = depthOf.get(group.id) ?? 0;

  // Связи: от правого края родителя к левому краю ребёнка.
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
