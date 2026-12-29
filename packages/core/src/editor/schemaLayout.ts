// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// ─── Раскладка графа схемы для Design View ───────────────────────────────────
// Поток слева направо: узел стоит в своей колонке, дети раскладываются сеткой
// (несколько в ряд). Группы охватывают своих детей, узлы и рамки не пересекаются.
// Поддерживаются настраиваемые ширины/отступы, детали, описания и плейсхолдеры.

import type { SchemaGraph, SchemaGraphNode } from './schemaGraph.js';

/** Размеры карточки узла по умолчанию (базовая ширина и высота с деталями). */
export const NODE_WIDTH = 200;
export const NODE_HEIGHT = 64;
/** Горизонтальный зазор между колонками (место для связей) по умолчанию. */
export const COLUMN_GAP = 40;
/** Вертикальный зазор между соседними карточками по умолчанию. */
export const ROW_GAP = 20;
/** Отступ содержимого внутри группы. */
export const GROUP_PADDING = 12;
/** Отступ заголовка группы. */
export const GROUP_HEADER = 24;
/** Зазор между поддеревьями соседних групп. */
export const SUBTREE_GAP = 16;
/** Сколько карточек в ряду у группы: держит диаграмму компактной. */
export const GRID_COLUMNS = 4;

/** Метрики карточки для отрисовки (используются и раскладкой, и UI). */
export const CARD_FONT_CHAR_WIDTH = 7;
export const CARD_PADDING_X = 10;
export const CARD_NAME_Y = 20;
export const CARD_TYPE_Y = 38;
export const CARD_DETAIL_Y = 55;
export const CARD_DETAIL_STEP = 15;
/** Базовая высота карточки: компактнее прежней 64 px (плотность без потери читаемости). */
export const CARD_BASE_HEIGHT = 58;
export const CARD_COMPACT_HEIGHT = 34;
export const CARD_DESC_GAP = 8;
export const CARD_DESC_ASCENT = 10;
export const CARD_DESC_STEP = 13;
export const PLACEHOLDER_HEIGHT = 30;
/** Свободное поле вокруг диаграммы при вписывании (по 17% с каждой стороны). */
export const SCHEMA_FIT_MARGIN = 0.17;
/** Минимальный и максимальный масштаб вписывания: мелкие детали не должны сливаться. */
export const SCHEMA_FIT_MIN_ZOOM = 0.2;
export const SCHEMA_FIT_MAX_ZOOM = 1.6;

/**
 * Масштаб и сдвиг, при которых диаграмма занимает ~66% площади холста (коэффициент
 * 0.66 по каждой оси) и остаётся поле ~17% с каждой стороны, чтобы блоки не упирались
 * в панели и границы окна.
 */
export function fitSchemaToViewport(
  viewportWidth: number,
  viewportHeight: number,
  contentWidth: number,
  contentHeight: number,
  coverage = 0.66,
): { zoom: number; x: number; y: number } | null {
  if (!viewportWidth || !viewportHeight || !contentWidth || !contentHeight) return null;
  const scale = Math.min((viewportWidth * coverage) / contentWidth, (viewportHeight * coverage) / contentHeight);
  const zoom = Math.max(SCHEMA_FIT_MIN_ZOOM, Math.min(SCHEMA_FIT_MAX_ZOOM, scale));
  // Центрируем: свободное место делится пополам (при coverage 0.66 это ~17% с каждой стороны).
  const x = (viewportWidth - contentWidth * zoom) / 2;
  const y = (viewportHeight - contentHeight * zoom) / 2;
  return { zoom, x, y };
}

/** Вид плейсхолдера добавления. */
export type PlaceholderKind = 'property' | 'items';

/** Настройки отображения схемы (сохраняются в профиль). */
export interface SchemaDisplaySettings {
  widths: { min: number; max: number };
  distances: { parentChild: number; childChild: number };
  showDetails: boolean;
  descriptions: { show: boolean; limitWidth: number };
  placeholders: boolean;
}

/** Значения по умолчанию для настроек отображения. */
export const DEFAULT_SCHEMA_DISPLAY: SchemaDisplaySettings = {
  widths: { min: 160, max: 300 },
  distances: { parentChild: COLUMN_GAP, childChild: ROW_GAP },
  showDetails: true,
  descriptions: { show: false, limitWidth: 240 },
  placeholders: true,
};

/** Предустановленные профили отображения (Predefined). */
export const SCHEMA_DISPLAY_PRESETS: Readonly<Record<'default' | 'compact' | 'detailed', SchemaDisplaySettings>> = {
  default: DEFAULT_SCHEMA_DISPLAY,
  compact: {
    widths: { min: 140, max: 220 },
    distances: { parentChild: 24, childChild: 12 },
    showDetails: false,
    descriptions: { show: false, limitWidth: 200 },
    placeholders: true,
  },
  detailed: {
    widths: { min: 200, max: 360 },
    distances: { parentChild: 56, childChild: 24 },
    showDetails: true,
    descriptions: { show: true, limitWidth: 260 },
    placeholders: true,
  },
};

export type SchemaDisplayPresetName = keyof typeof SCHEMA_DISPLAY_PRESETS;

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

/** Размещённый плейсхолдер добавления внутри группы. */
export interface LaidOutPlaceholder extends Rect {
  parentId: string;
  kind: PlaceholderKind;
}

/** Результат раскладки. */
export interface SchemaLayout {
  nodes: LaidOutNode[];
  groups: LaidOutGroup[];
  placeholders: LaidOutPlaceholder[];
  /** Видимые связи: от узла к узлу, ортогональные ломаные. */
  edges: { from: string; to: string; kind: string; points: { x: number; y: number }[] }[];
  width: number;
  height: number;
}

/** Параметры раскладки. */
export interface LayoutOptions {
  collapsed?: ReadonlySet<string>;
  widths?: { min?: number; max?: number };
  distances?: { parentChild?: number; childChild?: number };
  showDetails?: boolean;
  descriptions?: { show?: boolean; limitWidth?: number };
  placeholders?: boolean;
}

/** Приводит параметры раскладки к полным настройкам с допустимыми значениями. */
export function normalizeDisplaySettings(options: LayoutOptions = {}): SchemaDisplaySettings {
  const minRaw = Math.round(options.widths?.min ?? DEFAULT_SCHEMA_DISPLAY.widths.min);
  const maxRaw = Math.round(options.widths?.max ?? DEFAULT_SCHEMA_DISPLAY.widths.max);
  const min = Math.max(80, minRaw);
  const max = Math.max(min, maxRaw);
  return {
    widths: { min, max },
    distances: {
      parentChild: Math.max(8, Math.round(options.distances?.parentChild ?? DEFAULT_SCHEMA_DISPLAY.distances.parentChild)),
      childChild: Math.max(4, Math.round(options.distances?.childChild ?? DEFAULT_SCHEMA_DISPLAY.distances.childChild)),
    },
    showDetails: options.showDetails ?? DEFAULT_SCHEMA_DISPLAY.showDetails,
    descriptions: {
      show: options.descriptions?.show ?? DEFAULT_SCHEMA_DISPLAY.descriptions.show,
      limitWidth: Math.max(80, Math.round(options.descriptions?.limitWidth ?? DEFAULT_SCHEMA_DISPLAY.descriptions.limitWidth)),
    },
    placeholders: options.placeholders ?? DEFAULT_SCHEMA_DISPLAY.placeholders,
  };
}

/** Сериализует профиль отображения в JSON (формат файла профиля, версия 1). */
export function serializeSchemaDisplayProfile(settings: SchemaDisplaySettings): string {
  const normalized = normalizeDisplaySettings(settings);
  return JSON.stringify(
    {
      version: 1,
      widths: { ...normalized.widths },
      distances: { ...normalized.distances },
      show: {
        details: normalized.showDetails,
        placeholders: normalized.placeholders,
        descriptions: normalized.descriptions.show,
      },
      descriptionWidth: normalized.descriptions.limitWidth,
    },
    null,
    2,
  );
}

/** Разбирает и проверяет профиль отображения; при ошибке настройки не меняются. */
export function parseSchemaDisplayProfile(
  text: string,
): { ok: true; settings: SchemaDisplaySettings } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Profile is not valid JSON' };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'Profile must be a JSON object' };
  const object = raw as Record<string, unknown>;
  if (object.version !== 1) return { ok: false, error: 'Unsupported profile version' };
  const widths = object.widths as Record<string, unknown> | undefined;
  const distances = object.distances as Record<string, unknown> | undefined;
  const show = object.show as Record<string, unknown> | undefined;
  const number = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
  if (!widths || !number(widths.min) || !number(widths.max)) return { ok: false, error: 'Profile widths are invalid' };
  if (!distances || !number(distances.parentChild) || !number(distances.childChild)) {
    return { ok: false, error: 'Profile distances are invalid' };
  }
  if (!show || typeof show.details !== 'boolean' || typeof show.placeholders !== 'boolean' || typeof show.descriptions !== 'boolean') {
    return { ok: false, error: 'Profile show flags are invalid' };
  }
  if (!number(object.descriptionWidth)) return { ok: false, error: 'Profile descriptionWidth is invalid' };
  if (widths.min < 80 || widths.max < widths.min || widths.max > 800) return { ok: false, error: 'Profile width limits are out of range' };
  if (distances.parentChild < 8 || distances.childChild < 4 || distances.parentChild > 400 || distances.childChild > 400) {
    return { ok: false, error: 'Profile distances are out of range' };
  }
  if (object.descriptionWidth < 80 || object.descriptionWidth > 1200) return { ok: false, error: 'Profile descriptionWidth is out of range' };
  return {
    ok: true,
    settings: normalizeDisplaySettings({
      widths: { min: widths.min, max: widths.max },
      distances: { parentChild: distances.parentChild, childChild: distances.childChild },
      showDetails: show.details,
      placeholders: show.placeholders,
      descriptions: { show: show.descriptions, limitWidth: object.descriptionWidth },
    }),
  };
}

/** Подпись типа узла (как на карточке). */
export function schemaCardTypeLabel(node: SchemaGraphNode): string {
  if (node.ref) return node.ref;
  if (node.kind === 'composition') return node.name;
  return node.type ?? (node.isProperty ? 'any' : 'schema');
}

/** Строки деталей карточки: ограничения, enum, default. */
export function schemaCardLines(node: SchemaGraphNode): string[] {
  const lines: string[] = [];
  if (node.constraints.length > 0) lines.push(`Constraints: ${node.constraints.join(', ')}`);
  if (node.enumValues.length > 0) lines.push(`Enum: ${enumLabel(node.enumValues)}`);
  if (node.hasDefault) lines.push(`Default: ${scalarText(node.defaultValue)}`);
  return lines;
}

function enumLabel(values: unknown[]): string {
  const text = values.map(scalarText).join(', ');
  return text.length > 24 ? `${text.slice(0, 24)}…` : text;
}

function scalarText(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (value === true) return 'true';
  if (value === false) return 'false';
  return String(value);
}

/** Разбивает текст на строки по ширине (оценка по моноширинному шрифту). */
export function wrapTextLines(text: string, maxWidth: number): string[] {
  const chars = Math.max(4, Math.floor(maxWidth / CARD_FONT_CHAR_WIDTH));
  const out: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    if (paragraph === '') {
      out.push('');
      continue;
    }
    let rest = paragraph;
    while (rest.length > chars) {
      let cut = rest.lastIndexOf(' ', chars);
      if (cut <= 0) cut = chars;
      out.push(rest.slice(0, cut).trimEnd());
      rest = rest.slice(cut).trimStart();
    }
    out.push(rest);
  }
  return out.length > 0 ? out : [''];
}

/** Оценка размеров и текстов карточки узла. */
export interface SchemaCardLayout {
  width: number;
  height: number;
  /** Высота без описания (до добавления строк описания). */
  baseHeight: number;
  showDetails: boolean;
  typeLine: string | null;
  detailLines: string[];
  descriptionLines: string[];
}

/** Считает ширину/высоту и текстовые строки карточки. */
export function schemaCardLayout(node: SchemaGraphNode, settings: SchemaDisplaySettings): SchemaCardLayout {
  const showDetails = settings.showDetails;
  const detailLines = showDetails ? schemaCardLines(node) : [];
  const typeLine = showDetails ? `${schemaCardTypeLabel(node)}${node.cardinality ? ` ${node.cardinality}` : ''}` : null;
  const name = node.required ? `${node.name} *` : node.name;
  const maxChars = Math.max(
    name.length,
    typeLine?.length ?? 0,
    ...detailLines.map(line => line.length),
    1,
  );
  let desiredWidth = Math.max(NODE_WIDTH, maxChars * CARD_FONT_CHAR_WIDTH + CARD_PADDING_X * 2);
  if (settings.descriptions.show && node.description) {
    desiredWidth = Math.max(desiredWidth, Math.min(settings.descriptions.limitWidth + CARD_PADDING_X * 2, settings.widths.max));
  }
  const width = Math.min(settings.widths.max, Math.max(settings.widths.min, desiredWidth));
  const baseHeight = showDetails ? CARD_BASE_HEIGHT + Math.max(0, detailLines.length - 1) * CARD_DETAIL_STEP : CARD_COMPACT_HEIGHT;
  const descriptionLines =
    settings.descriptions.show && node.description
      ? wrapTextLines(node.description, Math.min(settings.descriptions.limitWidth, width - CARD_PADDING_X * 2))
      : [];
  const height = baseHeight + (descriptionLines.length > 0 ? CARD_DESC_GAP + descriptionLines.length * CARD_DESC_STEP : 0);
  return { width, height, baseHeight, showDetails, typeLine, detailLines, descriptionLines };
}

/** Дети узла по рёбрам: у ref-узла цель связи тоже ребёнок. */
function childrenOf(graph: SchemaGraph, node: SchemaGraphNode, byId: Map<string, SchemaGraphNode>): SchemaGraphNode[] {
  const ids = new Set(node.children);
  for (const edge of graph.edges) if (edge.from === node.id) ids.add(edge.to);
  return [...ids].map(id => byId.get(id)).filter((n): n is SchemaGraphNode => Boolean(n));
}

interface Size {
  width: number;
  height: number;
}

interface PlaceholderSpec {
  kind: PlaceholderKind;
  size: Size;
}

type Cell =
  | { type: 'node'; node: SchemaGraphNode; size: Size }
  | { type: 'placeholder'; placeholder: PlaceholderSpec; size: Size };

/** Делит массив на ряды по `columns` элементов. */
function chunk<T>(items: T[], columns: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += columns) out.push(items.slice(i, i + columns));
  return out;
}

/**
 * Раскладка графа: дерево слева направо, дети группы — сеткой по GRID_COLUMNS.
 * Каждый узел попадает ровно на своё место; группы охватывают детей.
 */
export function layoutSchemaGraph(graph: SchemaGraph, options: LayoutOptions = {}): SchemaLayout {
  const settings = normalizeDisplaySettings(options);
  const collapsed = options.collapsed ?? new Set<string>();
  const byId = new Map(graph.nodes.map(n => [n.id, n]));
  const laidNodes: LaidOutNode[] = [];
  const laidGroups: LaidOutGroup[] = [];
  const laidPlaceholders: LaidOutPlaceholder[] = [];
  const placed = new Map<string, LaidOutNode>();
  const cards = new Map<string, SchemaCardLayout>();
  const sizes = new Map<string, Size>();
  // Горизонтальный отступ между уровнями иерархии и вертикальный зазор между рядами соседей.
  const indentX = settings.distances.parentChild;
  const gapY = settings.distances.childChild;

  const cardOf = (node: SchemaGraphNode): SchemaCardLayout => {
    let card = cards.get(node.id);
    if (!card) {
      card = schemaCardLayout(node, settings);
      cards.set(node.id, card);
    }
    return card;
  };

  const placeholderWidth = (): number => Math.min(settings.widths.max, Math.max(settings.widths.min, 160));

  const kidsOf = (node: SchemaGraphNode): SchemaGraphNode[] => (collapsed.has(node.id) ? [] : childrenOf(graph, node, byId));

  const placeholdersOf = (node: SchemaGraphNode): PlaceholderSpec[] => {
    if (!settings.placeholders || collapsed.has(node.id) || !node.isGroup) return [];
    const size = { width: placeholderWidth(), height: PLACEHOLDER_HEIGHT };
    const out: PlaceholderSpec[] = [];
    if (node.isObject) out.push({ kind: 'property', size });
    if (node.isArray && !node.hasItems) out.push({ kind: 'items', size });
    return out;
  };

  const measure = (node: SchemaGraphNode): Size => {
    const cached = sizes.get(node.id);
    if (cached) return cached;
    const card = cardOf(node);
    // Свёрнутая группа и лист — обычная карточка.
    if (!node.isGroup || collapsed.has(node.id)) {
      const size = { width: card.width, height: card.height };
      sizes.set(node.id, size);
      return size;
    }
    const kids = kidsOf(node);
    const placeholders = placeholdersOf(node);
    const cells: Cell[] = [
      ...kids.map<Cell>(kid => {
        const childSize = measure(kid);
        return { type: 'node', node: kid, size: childSize };
      }),
      ...placeholders.map<Cell>(placeholder => ({ type: 'placeholder', placeholder, size: placeholder.size })),
    ];
    if (cells.length === 0) {
      const size = { width: card.width + GROUP_PADDING * 2, height: GROUP_HEADER + GROUP_PADDING * 2 };
      sizes.set(node.id, size);
      return size;
    }
    const columns = Math.min(GRID_COLUMNS, Math.max(1, Math.ceil(Math.sqrt(cells.length))));
    const rows = chunk(cells, columns);
    const columnWidths = Array.from({ length: columns }, (_, c) => Math.max(0, ...rows.map(row => row[c]?.size.width ?? 0)));
    const rowHeights = rows.map(row => Math.max(...row.map(cell => cell.size.height)));
    const contentWidth = Math.max(
      card.width,
      columnWidths.reduce((sum, w) => sum + w, 0) + COLUMN_GAP * Math.max(0, columns - 1),
    );
    const width = Math.max(card.width, indentX + contentWidth) + GROUP_PADDING;
    const height =
      GROUP_HEADER +
      GROUP_PADDING +
      rowHeights.reduce((sum, h) => sum + h, 0) +
      gapY * Math.max(0, rows.length - 1) +
      GROUP_PADDING;
    const size = { width, height };
    sizes.set(node.id, size);
    return size;
  };

  const place = (node: SchemaGraphNode, left: number, top: number): void => {
    const card = cardOf(node);
    const size = sizes.get(node.id) ?? measure(node);
    // Свёрнутая группа и лист — обычная карточка.
    if (!node.isGroup || collapsed.has(node.id)) {
      const laid: LaidOutNode = {
        id: node.id,
        x: left,
        y: top,
        width: card.width,
        height: card.height,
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
      width: Math.min(card.width, size.width),
      height: GROUP_HEADER,
      depth: 0,
      collapsed: false,
    });
    const kids = kidsOf(node);
    const placeholders = placeholdersOf(node);
    const cells: Cell[] = [
      ...kids.map<Cell>(kid => ({ type: 'node', node: kid, size: sizes.get(kid.id) ?? measure(kid) })),
      ...placeholders.map<Cell>(placeholder => ({ type: 'placeholder', placeholder, size: placeholder.size })),
    ];
    if (cells.length === 0) return;
    const columns = Math.min(GRID_COLUMNS, Math.max(1, Math.ceil(Math.sqrt(cells.length))));
    const rows = chunk(cells, columns);
    const columnWidths = Array.from({ length: columns }, (_, c) => Math.max(0, ...rows.map(row => row[c]?.size.width ?? 0)));
    let y = frameTop + GROUP_HEADER;
    for (const row of rows) {
      let x = frameLeft + indentX;
      let rowHeight = 0;
      for (let column = 0; column < row.length; column++) {
        const cell = row[column];
        if (cell.type === 'node') {
          place(cell.node, x, y);
        } else {
          laidPlaceholders.push({
            parentId: node.id,
            kind: cell.placeholder.kind,
            x,
            y,
            width: cell.placeholder.size.width,
            height: cell.placeholder.size.height,
          });
        }
        rowHeight = Math.max(rowHeight, cell.size.height);
        x += columnWidths[column] + COLUMN_GAP;
      }
      y += rowHeight + gapY;
    }
  };

  for (const rootId of graph.roots) {
    const root = byId.get(rootId);
    if (root) measure(root);
  }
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

  const width = Math.max(
    0,
    ...laidNodes.map(n => n.x + n.width),
    ...laidGroups.map(g => g.x + g.width),
    ...laidPlaceholders.map(p => p.x + p.width),
  );
  const height = Math.max(
    0,
    ...laidNodes.map(n => n.y + n.height),
    ...laidGroups.map(g => g.y + g.height),
    ...laidPlaceholders.map(p => p.y + p.height),
  );
  return { nodes: laidNodes, groups: laidGroups, placeholders: laidPlaceholders, edges, width, height };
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
