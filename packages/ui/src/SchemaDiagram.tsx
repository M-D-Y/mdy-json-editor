// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// ─── Диаграмма JSON Schema (пакет add-schema-view) ───────────────────────────
// Вид документа-схемы: карточки свойств, группы Properties / Items, связи $ref.
// Рендер на SVG без внешних библиотек; pan/zoom, Fit to screen, панель свойств.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EditorModel } from '@mdy-json-editor/core';
import {
  buildSchemaGraph,
  enumLabel,
  enumTitle,
  layoutSchemaGraph,
  scalarToken,
  type SchemaGraph,
  type SchemaGraphNode,
  type SchemaLayout,
} from '@mdy-json-editor/core';

export interface SchemaDiagramProps {
  editor: EditorModel;
  /** Высота области диаграммы. */
  height?: string;
  /** Переход к месту в тексте при выборе узла. */
  onShowText?: (path: (string | number)[]) => void;
  /** Обработчик экспорта SVG: получает готовую разметку. */
  onExportSvg?: (svg: string) => void;
}

/** Масштаб по умолчанию и границы. */
const MIN_ZOOM = 0.2;
const MAX_ZOOM = 2.5;

/** Цвет карточки по типу схемы. */
function typeClass(node: SchemaGraphNode): string {
  if (node.kind === 'ref') return 'jte-schema-node-ref';
  if (node.type === 'object') return 'jte-schema-node-object';
  if (node.type === 'array') return 'jte-schema-node-array';
  return 'jte-schema-node-scalar';
}

/** Подпись типа для карточки. */
function typeLabel(node: SchemaGraphNode): string {
  if (node.ref) return node.ref;
  if (node.kind === 'composition') return node.name;
  return node.type ?? 'schema';
}

/** Строки карточки: ограничения, enum, default. */
function cardLines(node: SchemaGraphNode): string[] {
  const lines: string[] = [];
  if (node.constraints.length > 0) lines.push(`Constraints: ${node.constraints.join(', ')}`);
  if (node.enumValues.length > 0) lines.push(`Enum: ${enumLabel(node.enumValues)}`);
  if (node.hasDefault) lines.push(`Default: ${scalarToken(node.defaultValue)}`);
  return lines;
}

/** Диаграмма схемы: граф, раскладка, выбор узла и панель свойств. */
export function SchemaDiagram({ editor, height = '100%', onShowText, onExportSvg }: SchemaDiagramProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [query, setQuery] = useState('');
  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const graph: SchemaGraph = useMemo(
    () => buildSchemaGraph(editor.getRows()[0] ?? null, editor.documentKind.kind),
    // Пересборка при каждой правке документа.
    [editor, editor.version],
  );
  const layout: SchemaLayout = useMemo(() => layoutSchemaGraph(graph, { collapsed }), [graph, collapsed]);

  const byId = useMemo(() => new Map(graph.nodes.map(n => [n.id, n])), [graph]);
  const selectedNode = selected ? (byId.get(selected) ?? null) : null;

  // Связи выбранного узла — для подсветки.
  const related = useMemo(() => {
    if (!selected) return new Set<string>();
    const out = new Set<string>([selected]);
    for (const edge of graph.edges) {
      if (edge.from === selected) out.add(edge.to);
      if (edge.to === selected) out.add(edge.from);
    }
    return out;
  }, [graph, selected]);

  const toggleGroup = useCallback((id: string) => {
    setCollapsed(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  // Поиск по имени поля: первый найденный узел выбирается и подсвечивается.
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return graph.nodes.filter(n => n.name.toLowerCase().includes(q));
  }, [graph, query]);

  const search = () => {
    const first = matches[0];
    if (!first) return;
    setSelected(first.id);
    const laid = layout.nodes.find(n => n.id === first.id);
    if (laid) setPan({ x: 40 - laid.x * zoom, y: 40 - laid.y * zoom });
  };

  /** Вписать диаграмму в область. */
  const fit = useCallback(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const box = svg.getBoundingClientRect();
    if (!box.width || !box.height || !layout.width || !layout.height) return;
    const scale = Math.min(box.width / (layout.width + 40), box.height / (layout.height + 40), MAX_ZOOM);
    setZoom(Math.max(MIN_ZOOM, scale));
    // Раскладка может начинаться выше нуля (группы с отступами) — сдвигаем её в видимую область.
    const minX = Math.min(0, ...layout.nodes.map(n => n.x), ...layout.groups.map(g => g.x));
    const minY = Math.min(0, ...layout.nodes.map(n => n.y), ...layout.groups.map(g => g.y));
    setPan({ x: 20 - minX * scale, y: 20 - minY * scale });
  }, [layout]);

  // При открытии диаграммы сразу вписываем её в область, чтобы не показывать край.
  useEffect(() => {
    fit();
    // Вписываем при смене размера диаграммы (документ, сворачивание групп).
  }, [fit]);

  const onMouseDown = (event: React.MouseEvent) => {
    if (event.button !== 0) return;
    dragRef.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
  };
  const onMouseMove = (event: React.MouseEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    setPan({ x: drag.panX + (event.clientX - drag.x), y: drag.panY + (event.clientY - drag.y) });
  };
  const onMouseUp = () => {
    dragRef.current = null;
  };
  const onWheel = (event: React.WheelEvent) => {
    event.preventDefault();
    const next = zoom * (event.deltaY < 0 ? 1.1 : 1 / 1.1);
    setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next)));
  };

  /** Экспорт текущей диаграммы в SVG-разметку. */
  const exportSvg = useCallback(() => {
    const svg = svgRef.current;
    if (!svg || !onExportSvg) return;
    // Экспортируется вся диаграмма целиком, без текущего сдвига и масштаба.
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(Math.ceil(layout.width + 40)));
    clone.setAttribute('height', String(Math.ceil(layout.height + 40)));
    clone.setAttribute('viewBox', `-20 -20 ${Math.ceil(layout.width + 40)} ${Math.ceil(layout.height + 40)}`);
    const content = clone.querySelector('g');
    content?.setAttribute('transform', 'translate(0 0) scale(1)');
    onExportSvg(new XMLSerializer().serializeToString(clone));
  }, [layout.width, layout.height, onExportSvg]);

  if (graph.nodes.length === 0) {
    return (
      <div className="jte-schema-diagram jte-schema-empty" style={{ height }}>
        This document is not a JSON Schema. Open a schema to see the diagram.
      </div>
    );
  }

  const nodeById = new Map(layout.nodes.map(n => [n.id, n]));

  return (
    <div className="jte-schema-diagram" style={{ height }}>
      <div className="jte-schema-toolbar" role="toolbar" aria-label="Diagram">
        <button type="button" className="jte-tool" onClick={fit}>
          Fit to screen
        </button>
        <button type="button" className="jte-tool" onClick={() => setZoom(z => Math.min(MAX_ZOOM, z * 1.2))} aria-label="Zoom in">
          +
        </button>
        <button type="button" className="jte-tool" onClick={() => setZoom(z => Math.max(MIN_ZOOM, z / 1.2))} aria-label="Zoom out">
          −
        </button>
        <span className="jte-schema-zoom">{Math.round(zoom * 100)}%</span>
        {onExportSvg && (
          <button type="button" className="jte-tool" onClick={exportSvg}>
            Save as SVG
          </button>
        )}
        <input
          type="search"
          className="jte-schema-search"
          placeholder="Find a field"
          aria-label="Find a field"
          value={query}
          onChange={event => setQuery(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter') search();
          }}
        />
        {query.trim() !== '' && (
          <span className="jte-schema-hits">
            {matches.length} {matches.length === 1 ? 'match' : 'matches'}
          </span>
        )}
      </div>
      <div className="jte-schema-body">
        <svg
          ref={svgRef}
          className="jte-schema-canvas"
          role="img"
          aria-label="Schema diagram"
          onMouseDown={onMouseDown}
          onMouseMove={onMouseMove}
          onMouseUp={onMouseUp}
          onMouseLeave={onMouseUp}
          onWheel={onWheel}
        >
          <g transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`}>
            {/* Рамки групп — отдельным слоем, чтобы вложенные не перекрывали подписи внешних. */}
            {layout.groups.map(group => (
              <rect
                key={`group-${group.id}`}
                className="jte-schema-group-frame"
                x={group.x}
                y={group.y}
                width={group.width}
                height={group.height}
                rx={6}
              />
            ))}

            {/* Связи. */}
            {layout.edges.map((edge, index) => {
              const dim = selected !== null && !(related.has(edge.from) && related.has(edge.to));
              const points = edge.points.map(p => `${p.x},${p.y}`).join(' ');
              return (
                <polyline
                  key={`edge-${index}`}
                  points={points}
                  className={`jte-schema-edge jte-schema-edge-${edge.kind}${dim ? ' jte-schema-dim' : ''}`}
                />
              );
            })}

            {/* Карточки узлов. */}
            {layout.nodes.map(node => {
              const data = byId.get(node.id);
              if (!data) return null;
              const isGroupHeader = layout.groups.some(g => g.id === node.id);
              // Свёрнутая группа — обычная карточка с кнопкой разворота.
              const isCollapsedCard = node.collapsed && data.isGroup;
              const dim = selected !== null && !related.has(node.id);
              const lines = cardLines(data);
              return (
                <g
                  key={`node-${node.id}`}
                  className={`jte-schema-node ${typeClass(data)}${selected === node.id ? ' jte-schema-selected' : ''}${
                    dim ? ' jte-schema-dim' : ''
                  }${isGroupHeader ? ' jte-schema-node-header' : ''}`}
                  onClick={event => {
                    event.stopPropagation();
                    setSelected(node.id);
                    onShowText?.(data.schemaPath);
                  }}
                >
                  <rect x={node.x} y={node.y} width={node.width} height={node.height} rx={4} />
                  <text x={node.x + 10} y={node.y + 20} className="jte-schema-name">
                    {data.required ? `${data.name} *` : data.name}
                  </text>
                  <text x={node.x + 10} y={node.y + 38} className="jte-schema-type">
                    {typeLabel(data)}
                    {data.cardinality ? ` ${data.cardinality}` : ''}
                  </text>
                  {lines.length > 0 && (
                    <text x={node.x + 10} y={node.y + 55} className="jte-schema-line">
                      {lines[0]}
                    </text>
                  )}
                  {isCollapsedCard && (
                    <g
                      className="jte-schema-collapse"
                      role="button"
                      aria-label="Expand group"
                      onClick={event => {
                        event.stopPropagation();
                        toggleGroup(node.id);
                      }}
                    >
                      <rect x={node.x + node.width - 22} y={node.y + 4} width={18} height={18} rx={3} />
                      <text x={node.x + node.width - 13} y={node.y + 17} textAnchor="middle">
                        +
                      </text>
                    </g>
                  )}
                  {data.enumValues.length > 0 && <title>{enumTitle(data.enumValues)}</title>}
                </g>
              );
            })}

            {/* Подписи и кнопки групп — поверх рамок и карточек. */}
            {layout.groups.map(group => {
              const node = byId.get(group.id);
              return (
                <g key={`group-label-${group.id}`} className="jte-schema-group">
                  <text x={group.x + 8} y={group.y + 17} className="jte-schema-group-label">
                    {node?.name ?? ''}
                    {node?.cardinality ? ` ${node.cardinality}` : ''}
                    {node && node.constraints.length > 0 ? ` · ${node.constraints.join(', ')}` : ''}
                  </text>
                  <g
                    className="jte-schema-collapse"
                    role="button"
                    aria-label="Collapse group"
                    onClick={event => {
                      event.stopPropagation();
                      toggleGroup(group.id);
                    }}
                  >
                    <rect x={group.x + group.width - 22} y={group.y + 4} width={18} height={18} rx={3} />
                    <text x={group.x + group.width - 13} y={group.y + 17} textAnchor="middle">
                      −
                    </text>
                  </g>
                </g>
              );
            })}
          </g>
        </svg>
        {selectedNode && (
          <aside className="jte-schema-props" aria-label="Node properties">
            <h3>{selectedNode.name}</h3>
            <dl>
              <dt>Type</dt>
              <dd>{typeLabel(selectedNode)}</dd>
              {selectedNode.cardinality && (
                <>
                  <dt>Cardinality</dt>
                  <dd>{selectedNode.cardinality}</dd>
                </>
              )}
              {selectedNode.constraints.length > 0 && (
                <>
                  <dt>Constraints</dt>
                  <dd>{selectedNode.constraints.join(', ')}</dd>
                </>
              )}
              {selectedNode.enumValues.length > 0 && (
                <>
                  <dt>Enum</dt>
                  <dd>{enumTitle(selectedNode.enumValues)}</dd>
                </>
              )}
              {selectedNode.hasDefault && (
                <>
                  <dt>Default</dt>
                  <dd>{scalarToken(selectedNode.defaultValue)}</dd>
                </>
              )}
              {selectedNode.description && (
                <>
                  <dt>Description</dt>
                  <dd>{selectedNode.description}</dd>
                </>
              )}
              <dt>Path</dt>
              <dd className="jte-schema-path">{selectedNode.schemaPath.join('.')}</dd>
            </dl>
            <button type="button" className="jte-tool" onClick={() => onShowText?.(selectedNode.schemaPath)}>
              Show in text
            </button>
          </aside>
        )}
      </div>
    </div>
  );
}
