// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// ─── Diagram Design View ─────────────────────────────────────────────────────
// Рабочая область визуального проектирования JSON Schema: редактирование на
// диаграмме и в инспекторе, Overview, настройки отображения, плейсхолдеры,
// сессионное состояние Specified и внешние схемы. Все правки — через EditorModel.

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  CARD_DESC_ASCENT,
  CARD_DESC_GAP,
  CARD_DESC_STEP,
  CARD_DETAIL_STEP,
  CARD_DETAIL_Y,
  CARD_NAME_Y,
  CARD_TYPE_Y,
  DEFAULT_SCHEMA_DISPLAY,
  GROUP_HEADER,
  addSchemaItems,
  addSchemaProperty,
  buildSchemaGraph,
  createEditor,
  enumTitle,
  fitSchemaToViewport,
  layoutSchemaGraph,
  normalizeDisplaySettings,
  plainValueOf,
  readSchemaKeywords,
  removeSchemaDefinition,
  removeSchemaProperty,
  schemaCardLayout,
  schemaCardTypeLabel,
  schemaUriOf,
  schemaVersionOfRoot,
  setSchemaVersion,
  type DocNode,
  type EditorModel,
  type SchemaDisplaySettings,
  type SchemaGraph,
  type SchemaGraphNode,
  type SchemaVersion,
  type ScalarValue,
} from '@mdy-json-editor/core';
import { useEditor } from './useEditor.js';
import { useT, type LocaleCode, type Messages as LocaleMessages } from './i18n.js';
import { SchemaInspector } from './SchemaInspector.js';
import { SchemaSettingsDialog } from './SchemaSettingsDialog.js';

/** Файл внешней схемы, подключённый в текущей сессии. */
interface ExternalSchema {
  name: string;
  path?: string | null;
  text: string;
}

interface InactivePreview {
  type: string | null;
  constraints: string[];
  enumValues: ScalarValue[];
  defaultValue: ScalarValue | null;
  hasDefault: boolean;
  description: string | null;
  cardinality: string | null;
}

/** Снимок неактивного элемента (Specified снят) в текущей сессии. */
interface InactiveEntry {
  id: string;
  kind: 'property' | 'definition';
  name: string;
  ownerDocId: string;
  mapKey: string;
  rawValue: string;
  required: boolean;
  nextKey: string | null;
  preview: InactivePreview;
}

type OverviewMode = 'tree' | 'table';

export interface SchemaDiagramProps {
  editor: EditorModel;
  /** Высота области диаграммы. */
  height?: string;
  /** Переход к месту в тексте при выборе узла или кнопке {t('schema.node.showInText')}. */
  onShowText?: (path: (string | number)[]) => void;
  /** Обработчик экспорта SVG: получает готовую разметку. */
  onExportSvg?: (svg: string) => void;
  /** Запретить редактирование (диаграмма только для просмотра). */
  readOnly?: boolean;
  /** Настройки отображения (управляемый режим); без них хранятся внутри компонента. */
  settings?: SchemaDisplaySettings;
  onSettingsChange?: (settings: SchemaDisplaySettings) => void;
  /** Ошибка правки/файловой операции. */
  onError?: (message: string) => void;
  /** Загрузка профиля настроек (JSON-файл). */
  onLoadProfile?: () => Promise<{ name: string; text: string } | null>;
  /** Сохранение профиля настроек. */
  onSaveProfile?: (text: string, suggestedName: string) => Promise<boolean>;
  /** Выбор файла внешней схемы. */
  onAddExternalSchema?: () => Promise<{ name: string; text: string; path?: string | null } | null>;
  /** Повторное чтение внешней схемы (обновление). */
  onRefreshExternalSchema?: (name: string, path?: string | null) => Promise<{ name: string; text: string } | null>;
  /** Язык интерфейса: по умолчанию русский. */
  locale?: LocaleCode;
  /** Словари языков, например { de }; новый язык подключается без правки компонентов. */
  messages?: Readonly<Record<string, Partial<LocaleMessages>>>;
}

/** Масштаб по умолчанию и границы. */
const MIN_ZOOM = 0.2;
const MAX_ZOOM = 2.5;

/** Цветовая категория бейджа типа для карточки/заголовка. */
function badgeType(node: SchemaGraphNode): { key: string; label: string } | null {
  if (node.kind === 'composition') return { key: 'any', label: node.name };
  if (node.ref) return { key: 'any', label: 'ref' };
  if (node.type === 'object' || node.type === 'array' || node.type === 'string') {
    return { key: node.type, label: node.type };
  }
  if (node.type === 'integer') return { key: 'integer', label: 'integer' };
  if (node.type === 'number') return { key: 'number', label: 'number' };
  if (node.type === 'boolean') return { key: 'boolean', label: 'boolean' };
  if (node.type === 'null') return { key: 'null', label: 'null' };
  if (node.isProperty || node.type === null) return { key: 'any', label: 'any' };
  return null;
}

function badgeWidth(label: string): number {
  return Math.max(36, Math.min(72, label.length * 6 + 14));
}

/** Непрозрачный SVG-бейдж типа: скруглённая плашка + подпись. */
function TypeBadge({
  x,
  y,
  typeKey,
  label,
  textAnchor = 'start',
}: {
  x: number;
  y: number;
  typeKey: string;
  label: string;
  textAnchor?: 'start' | 'end';
}) {
  const { t } = useT();
  const width = badgeWidth(label);
  const left = textAnchor === 'end' ? x - width : x;
  return (
    <>
      <rect
        className={`jte-schema-badge jte-schema-badge-${typeKey}`}
        x={left}
        y={y}
        width={width}
        height={16}
        rx={8}
      />
      <text className="jte-schema-badge-text" x={left + width / 2} y={y + 11.5}>
        {label}
      </text>
    </>
  );
}

/** Цвет карточки по типу схемы. */
function typeClass(node: SchemaGraphNode): string {
  if (node.kind === 'ref') return 'jte-schema-node-ref';
  if (node.type === 'object') return 'jte-schema-node-object';
  if (node.type === 'array') return 'jte-schema-node-array';
  return 'jte-schema-node-scalar';
}

function basename(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Строит граф с неактивными (Specified) элементами как призрачными карточками. */
function graphWithInactive(base: SchemaGraph, inactive: InactiveEntry[]): SchemaGraph {
  const nodes = base.nodes.map(node => ({ ...node, children: [...node.children] }));
  const edges = [...base.edges];
  const roots = [...base.roots];
  for (const entry of inactive) {
    let parent = entry.kind === 'property' ? nodes.find(node => node.docId === entry.ownerDocId && node.external === null) : undefined;
    const key = `inactive:${entry.id}`;
    const ghost: SchemaGraphNode = {
      id: key,
      docId: key,
      key,
      external: null,
      kind: 'property',
      name: entry.name,
      type: entry.preview.type,
      declaredType: entry.preview.type,
      container: null,
      hasItems: false,
      constraints: entry.preview.constraints,
      enumValues: entry.preview.enumValues,
      defaultValue: entry.preview.defaultValue,
      hasDefault: entry.preview.hasDefault,
      cardinality: entry.preview.cardinality,
      required: entry.required,
      description: entry.preview.description,
      refTarget: null,
      ref: null,
      schemaPath: [],
      children: [],
      parent: parent?.id ?? null,
      isGroup: false,
      isRoot: false,
      isProperty: entry.kind === 'property',
      isDefinition: entry.kind === 'definition',
      isObject: false,
      isArray: false,
    };
    nodes.push(ghost);
    if (parent) {
      parent.children.push(ghost.id);
      edges.push({ from: parent.id, to: ghost.id, kind: 'property' });
    } else {
      if (!parent && entry.kind === 'property') {
        // Родитель скрыт фильтром/не найден — показываем карточку у корней, чтобы её можно было вернуть.
        parent = undefined;
      }
      roots.push(ghost.id);
    }
  }
  return { ...base, nodes, edges, roots };
}

/** Доступность неактивного элемента по документу (после Undo/Redo или ручной правки). */
function inactiveEntryPresent(editor: EditorModel, entry: InactiveEntry): boolean {
  const owner = editor.getNode(entry.ownerDocId);
  if (!owner) return false;
  const map = owner.children.find(child => child.key === entry.mapKey);
  if (!map || map.kind !== 'object') return false;
  return map.children.some(child => child.key === entry.name);
}

/** Панель свойств только для просмотра (OpenAPI, внешние узлы, узлы не-объекты). */
function ReadOnlyProperties({
  node,
  onShowText,
}: {
  node: SchemaGraphNode;
  onShowText?: (path: (string | number)[]) => void;
}) {
  const { t } = useT();
  return (
    <aside className="jte-schema-props" aria-label={t('schema.nodeProperties')}>
      <h3>{node.name}</h3>
      <dl>
        <dt>{t('schema.node.typeProperty')}</dt>
        <dd>{node.type === null ? t('schema.node.noType') : schemaCardTypeLabel(node)}</dd>
        {node.cardinality && (
          <>
            <dt>{t('schema.node.cardinalityLabel')}</dt>
            <dd>{node.cardinality}</dd>
          </>
        )}
        {node.constraints.length > 0 && (
          <>
            <dt>{t('schema.node.constraints')}</dt>
            <dd>{node.constraints.join(', ')}</dd>
          </>
        )}
        {node.enumValues.length > 0 && (
          <>
            <dt>{t('schema.node.enum')}</dt>
            <dd>{enumTitle(node.enumValues)}</dd>
          </>
        )}
        {node.hasDefault && (
          <>
            <dt>{t('schema.node.default')}</dt>
            <dd>{node.defaultValue === null ? 'null' : String(node.defaultValue)}</dd>
          </>
        )}
        {node.description && (
          <>
            <dt>{t('schema.node.description')}</dt>
            <dd>{node.description}</dd>
          </>
        )}
        <dt>{t('schema.node.path')}</dt>
        <dd className="jte-schema-path">{node.schemaPath.join('.')}</dd>
      </dl>
      <button type="button" className="jte-tool" onClick={() => onShowText?.(node.schemaPath)}>
        {t('schema.node.showInText')}
      </button>
    </aside>
  );
}

/** Инспектор неактивного элемента: параметры сохранены в сессии, в JSON его нет. */
function InactiveInspector({
  entry,
  editable,
  onRestore,
}: {
  entry: InactiveEntry;
  editable: boolean;
  onRestore: () => void;
}) {
  const { t } = useT();
  return (
    <aside className="jte-schema-props jte-schema-inspector jte-schema-inspector-inactive" aria-label={t('schema.nodeProperties')}>
      <div className="jte-schema-inspector-head">
        <h3>
          {entry.name} <span className="jte-schema-inactive-tag">{t('schema.node.inactive')}</span>
        </h3>
      </div>
      <p className="jte-schema-inactive-note">
        {t('schema.node.notInDocument')}
      </p>
      <label className="jte-schema-check">
        <input
          type="checkbox"
          checked={false}
          disabled={!editable}
          onChange={event => {
            if (event.target.checked) onRestore();
          }}
        />
        <span>{t('schema.node.specified')}</span>
      </label>
      <section className="jte-schema-section" aria-label={t('schema.inspector.details')}>
        <h4>{t('schema.inspector.details')}</h4>
        <dl>
          <dt>{t('schema.inspector.name')}</dt>
          <dd>{entry.name}</dd>
          <dt>{t('schema.node.typeProperty')}</dt>
          <dd>{entry.preview.type ?? t('schema.node.noType')}</dd>
          {entry.preview.description && (
            <>
              <dt>{t('schema.node.description')}</dt>
              <dd>{entry.preview.description}</dd>
            </>
          )}
        </dl>
      </section>
      {entry.preview.constraints.length > 0 && (
        <section className="jte-schema-section" aria-label={t('schema.inspector.constraints')}>
          <h4>{t('schema.inspector.constraints')}</h4>
          <dl>
            <dt>{t('schema.node.constraints')}</dt>
            <dd>{entry.preview.constraints.join(', ')}</dd>
          </dl>
        </section>
      )}
    </aside>
  );
}

/** Диаграмма схемы: Design View для JSON Schema; для OpenAPI и без прав — просмотр. */
export function SchemaDiagramInner({
  editor,
  height = '100%',
  onShowText,
  onExportSvg,
  readOnly = false,
  settings: settingsProp,
  onSettingsChange,
  onError,
  onLoadProfile,
  onSaveProfile,
  onAddExternalSchema,
  onRefreshExternalSchema,
}: SchemaDiagramProps) {
  const { version } = useEditor(editor);
  const { t, e } = useT();
  const root = editor.getRows()[0] ?? null;
  const docKind = editor.documentKind.kind;
  const isSchema = docKind === 'json-schema';
  const versionName: SchemaVersion | null = isSchema ? schemaVersionOfRoot(root) : null;
  const editable = !readOnly && isSchema && editor.valid && versionName !== null;

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  /** Пользовательские переключения «−/+»: то, что не входит в defaultCollapsed. */
  const [collapsedKeys, setCollapsedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  /** Пользователь сам менял масштаб (зум/панорамирование) — не перевписывать автоматически. */
  const userZoomedRef = useRef(false);
  /** Последняя автоматическая подгонка: предпочтение ~0.66 (60–70% холста), иначе классическое вписывание. */
  const fitCoverageRef = useRef(0.66);
  const [query, setQuery] = useState('');
  const [overviewMode, setOverviewMode] = useState<OverviewMode>('tree');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [innerSettings, setInnerSettings] = useState<SchemaDisplaySettings>(() =>
    normalizeDisplaySettings(settingsProp ?? DEFAULT_SCHEMA_DISPLAY),
  );
  const display = settingsProp ? normalizeDisplaySettings(settingsProp) : innerSettings;
  const [banner, setBanner] = useState<string | null>(null);
  const [inactive, setInactive] = useState<InactiveEntry[]>([]);
  const [externals, setExternals] = useState<ExternalSchema[]>([]);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const fittedEditorRef = useRef<EditorModel | null>(null);

  const report = useCallback(
    (message: string | undefined) => {
      if (!message) return;
      setBanner(message);
      onError?.(message);
    },
    [onError],
  );

  const changeSettings = useCallback(
    (next: SchemaDisplaySettings) => {
      const normalized = normalizeDisplaySettings(next);
      setInnerSettings(normalized);
      onSettingsChange?.(normalized);
    },
    [onSettingsChange],
  );

  // Внешние схемы: отдельные редакторы для разбора и карты принадлежности узлов.
  const externalContext = useMemo(() => {
    const items = externals.map(ext => ({ ext, editor: createEditor({ text: ext.text, format: 'auto' }) }));
    const roots = new Map<string, DocNode>();
    const sources = new WeakMap<DocNode, string>();
    for (const item of items) {
      const rootNode = item.editor.getRows()[0];
      if (!rootNode) continue;
      roots.set(item.ext.name, rootNode);
      const walk = (node: DocNode): void => {
        sources.set(node, item.ext.name);
        node.children.forEach(walk);
      };
      walk(rootNode);
    }
    const resolveExternal = (ref: string): DocNode | null => {
      const [base, fragment = ''] = ref.split('#');
      const clean = base.replace(/^\.\//, '');
      const item = items.find(candidate => candidate.ext.name === base || candidate.ext.name === clean || candidate.ext.path === base);
      if (!item) return null;
      const rootNode = roots.get(item.ext.name);
      if (!rootNode) return null;
      if (!fragment || fragment === '/') return rootNode;
      let node: DocNode | null = rootNode;
      for (const rawSegment of fragment.replace(/^\//, '').split('/')) {
        const segment = decodeURIComponent(rawSegment).replace(/~1/g, '/').replace(/~0/g, '~');
        if (!node) return null;
        const next: DocNode | undefined =
          node.kind === 'array'
            ? node.children.find(child => String(child.index) === segment)
            : node.children.find(child => child.key === segment);
        node = next ?? null;
      }
      return node;
    };
    return { editors: items, roots, sources, resolveExternal };
  }, [externals]);

  const baseGraph: SchemaGraph = useMemo(
    () =>
      buildSchemaGraph(editor.getRows()[0] ?? null, editor.documentKind.kind, {
        resolveExternal: externalContext.resolveExternal,
        externalSource: node => externalContext.sources.get(node) ?? null,
      }),
    // version — пересборка графа при каждом изменении документа.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [editor, version, externalContext],
  );

  /**
   * По умолчанию при открытии схемы все группы с детьми свёрнуты: видны только
   * карточки корней (и отдельные корни определений), а вложенные элементы, их
   * плейсхолдеры и рамки раскрываются по «+». Свёрнутость задаётся по стабильным
   * ключам key, а пользовательские переключения хранятся отдельно в collapsedKeys.
   */
  const defaultCollapsed = useMemo(() => {
    const ids = new Set<string>();
    const byId = new Map(baseGraph.nodes.map(node => [node.id, node]));
    const walk = (id: string): void => {
      const node = byId.get(id);
      if (!node) return;
      const kids = new Set(node.children);
      for (const edge of baseGraph.edges) if (edge.from === id) kids.add(edge.to);
      for (const kidId of kids) walk(kidId);
      if (node.isGroup && !node.ref && kids.size > 0) ids.add(node.key);
    };
    for (const rootId of baseGraph.roots) walk(rootId);
    return ids;
  }, [baseGraph]);

  const effectiveCollapsed = useMemo(() => {
    const next = new Set(defaultCollapsed);
    for (const key of collapsedKeys) {
      if (next.has(key)) next.delete(key);
      else next.add(key);
    }
    return next;
  }, [defaultCollapsed, collapsedKeys]);

  const visibleInactive = useMemo(() => inactive.filter(entry => !inactiveEntryPresent(editor, entry)), [inactive, editor, version]);
  const graph = useMemo(() => graphWithInactive(baseGraph, visibleInactive), [baseGraph, visibleInactive]);

  const collapsedIds = useMemo(
    () => new Set(graph.nodes.filter(node => effectiveCollapsed.has(node.key)).map(node => node.id)),
    [graph, effectiveCollapsed],
  );
  const layoutOptions = useMemo(
    () => ({
      collapsed: collapsedIds,
      widths: display.widths,
      distances: display.distances,
      showDetails: display.showDetails,
      descriptions: display.descriptions,
      placeholders: editable && display.placeholders,
    }),
    [collapsedIds, display, editable],
  );
  const layout = useMemo(() => layoutSchemaGraph(graph, layoutOptions), [graph, layoutOptions]);

  const byId = useMemo(() => new Map(graph.nodes.map(node => [node.id, node])), [graph]);
  const byKey = useMemo(() => new Map(graph.nodes.map(node => [node.key, node])), [graph]);
  const selectedNode = selectedKey ? (byKey.get(selectedKey) ?? null) : null;
  const selectedInactive = selectedKey?.startsWith('inactive:')
    ? (visibleInactive.find(entry => `inactive:${entry.id}` === selectedKey) ?? null)
    : null;
  const selectedDoc = selectedNode && !selectedNode.external && !selectedNode.key.startsWith('inactive:')
    ? editor.getNode(selectedNode.docId)
    : undefined;

  const linksOf = useCallback((startId: string, graphValue: SchemaGraph): Set<string> => {
    const out = new Set<string>();
    const byId = new Map(graph.nodes.map(node => [node.id, node]));
    const add = (id: string, queue: string[]): void => {
      if (out.has(id)) return;
      out.add(id);
      queue.push(id);
    };
    const queue = [startId];
    out.add(startId);
    // Непосредственные соседи по рёбрам + переходы по $ref в обе стороны:
    // выбор узла подсвечивает связанные узлы (и цель ссылки, и все ссылки на неё),
    // а остальные элементы остаются читаемыми (лёгкое затухание, а не скрытие).
    while (queue.length > 0) {
      const current = queue.pop()!;
      const data = byId.get(current);
      const targets = new Set<string>();
      if (data) {
        for (const edge of graphValue.edges) {
          if (edge.from === current) targets.add(edge.to);
          if (edge.to === current) targets.add(edge.from);
        }
        if (data.refTarget) targets.add(data.refTarget);
        for (const node of graphValue.nodes) {
          if (node.refTarget === current) targets.add(node.id);
        }
      }
      for (const target of targets) add(target, queue);
    }
    return out;
  }, []);

  const related = useMemo(() => {
    if (selectedNode) return linksOf(selectedNode.id, graph);
    if (hoveredKey) {
      const hovered = byKey.get(hoveredKey);
      if (hovered) return linksOf(hovered.id, graph);
    }
    return new Set<string>();
  }, [graph, byKey, linksOf, selectedNode, hoveredKey]);
  const highlightedNode = selectedNode ?? (hoveredKey ? (byKey.get(hoveredKey) ?? null) : null);

  const toggleCollapse = useCallback((key: string) => {
    setCollapsedKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  // Поиск по имени: выбирает и центрирует первый найденный узел.
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return graph.nodes.filter(node => node.name.toLowerCase().includes(q));
  }, [graph, query]);

  const centerOn = useCallback(
    (nodeId: string) => {
      const laid = layout.nodes.find(node => node.id === nodeId);
      if (laid) setPan({ x: 40 - laid.x * zoom, y: 40 - laid.y * zoom });
    },
    [layout, zoom],
  );

  const search = () => {
    const first = matches[0];
    if (!first) return;
    // Разворачиваем предков найденного узла.
    const ancestors: string[] = [];
    let parentId = first.parent;
    while (parentId) {
      const parent = byId.get(parentId);
      if (!parent) break;
      ancestors.push(parent.key);
      parentId = parent.parent;
    }
    if (ancestors.some(key => effectiveCollapsed.has(key))) {
      setCollapsedKeys(prev => {
        const next = new Set(prev);
        for (const key of ancestors) {
          if (effectiveCollapsed.has(key)) next.add(key);
        }
        return next;
      });
    }
    setSelectedKey(first.key);
    centerOn(first.id);
  };

  /** Общая математика вписывания диаграммы в холст; возвращает false, если размеры ещё не известны. */
  const computeFit = useCallback(
    (preferCoverage: number): { zoom: number; x: number; y: number } | null => {
      const svg = svgRef.current;
      if (!svg || !layout.width || !layout.height) return null;
      const box = svg.getBoundingClientRect();
      const width = box.width || svg.clientWidth;
      const height = box.height || svg.clientHeight;
      if (!width || !height) return null;
      const minX = Math.min(0, ...layout.nodes.map(node => node.x), ...layout.groups.map(group => group.x));
      const minY = Math.min(0, ...layout.nodes.map(node => node.y), ...layout.groups.map(group => group.y));
      const maxX = Math.max(layout.width, ...layout.nodes.map(node => node.x + node.width));
      const maxY = Math.max(layout.height, ...layout.nodes.map(node => node.y + node.height));
      const contentWidth = maxX - minX;
      const contentHeight = maxY - minY;
      // Сначала пытаемся занять ~60–70% холста (coverage 0.66). Если из-за этого мелкие
      // детали стали бы неразличимы (зум < 0.45), вписываем целиком — читаемость важнее.
      let result: { zoom: number; x: number; y: number } | null = null;
      for (const coverage of [preferCoverage, 0.92]) {
        result = fitSchemaToViewport(width, height, contentWidth, contentHeight, coverage);
        if (result && result.zoom >= 0.45) {
          fitCoverageRef.current = coverage;
          break;
        }
      }
      if (!result) result = fitSchemaToViewport(width, height, contentWidth, contentHeight, preferCoverage);
      if (!result) return null;
      return {
        zoom: result.zoom,
        x: result.x - minX * result.zoom,
        y: result.y - minY * result.zoom,
      };
    },
    [layout],
  );

  /** Вписать диаграмму в область по кнопке Fit to screen. */
  const fit = useCallback(() => {
    const next = computeFit(0.66);
    if (!next) return;
    userZoomedRef.current = false;
    setZoom(next.zoom);
    setPan({ x: next.x, y: next.y });
  }, [computeFit]);

  // Автоматически вписываем при открытии/смене документа, пока пользователь не менял
  // масштаб вручную; при изменении размеров холста (окно, панели) подгоняем повторно.
  useEffect(() => {
    if (fittedEditorRef.current === editor) return;
    fittedEditorRef.current = editor;
    userZoomedRef.current = false;
    fit();
  }, [editor, fit]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (userZoomedRef.current) return;
      const next = computeFit(fitCoverageRef.current);
      if (!next) return;
      setZoom(current => (Math.abs(current - next.zoom) < 0.01 ? current : next.zoom));
      setPan(current => (Math.abs(current.x - next.x) < 1 && Math.abs(current.y - next.y) < 1 ? current : { x: next.x, y: next.y }));
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, [computeFit]);

  /** Ручной зум колесом/кнопками. */
  const manualZoom = useCallback((updater: (value: number) => number) => {
    userZoomedRef.current = true;
    setZoom(updater);
  }, []);

  /** Сдвиг холста перетаскиванием: пользователь зафиксировал текущий вид. */
  const manualPan = useCallback((next: { x: number; y: number }) => {
    userZoomedRef.current = true;
    setPan(next);
  }, []);

  const onMouseDown = (event: React.MouseEvent) => {
    if (event.button !== 0) return;
    dragRef.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
  };
  const onMouseMove = (event: React.MouseEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    manualPan({ x: drag.panX + (event.clientX - drag.x), y: drag.panY + (event.clientY - drag.y) });
  };
  const onMouseUp = () => {
    dragRef.current = null;
  };
  const onWheel = (event: React.WheelEvent) => {
    event.preventDefault();
    const next = zoom * (event.deltaY < 0 ? 1.1 : 1 / 1.1);
    manualZoom(() => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next)));
  };

  /** Экспорт текущей диаграммы в SVG-разметку. */
  const exportSvg = useCallback(() => {
    const svg = svgRef.current;
    if (!svg || !onExportSvg) return;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(Math.ceil(layout.width + 40)));
    clone.setAttribute('height', String(Math.ceil(layout.height + 40)));
    clone.setAttribute('viewBox', `-20 -20 ${Math.ceil(layout.width + 40)} ${Math.ceil(layout.height + 40)}`);
    const content = clone.querySelector('g');
    content?.setAttribute('transform', 'translate(0 0) scale(1)');
    onExportSvg(new XMLSerializer().serializeToString(clone));
  }, [layout.width, layout.height, onExportSvg]);

  /** Скрывает выбранное свойство/определение (Specified снят), сохраняя снимок в сессии. */
  const hideSelected = () => {
    if (!selectedNode || selectedNode.external) return;
    const node = editor.getNode(selectedNode.docId);
    if (!node) return;
    const map = node.parent;
    if (!map || map.kind !== 'object') return;
    const owner = map.parent;
    if (!owner) return;
    const mapKey = map.key ?? '';
    const isProperty = mapKey === 'properties';
    const isDefinition = ['definitions', '$defs', 'resourceDefinitions'].includes(mapKey);
    if (!isProperty && !isDefinition) return;
    const siblings = map.children;
    const nextSibling = siblings[siblings.indexOf(node) + 1];
    const rawValue = editor.text.slice(node.range.valueStart, node.range.valueEnd);
    const entry: InactiveEntry = {
      id: `${node.id}:${Date.now()}:${Math.random().toString(36).slice(2)}`,
      kind: isProperty ? 'property' : 'definition',
      name: node.key ?? selectedNode.name,
      ownerDocId: owner.id,
      mapKey,
      rawValue,
      required: Boolean(selectedNode.required),
      nextKey: nextSibling?.key ?? null,
      preview: {
        type: selectedNode.type,
        constraints: selectedNode.constraints,
        enumValues: selectedNode.enumValues,
        defaultValue: selectedNode.defaultValue,
        hasDefault: selectedNode.hasDefault,
        description: selectedNode.description,
        cardinality: selectedNode.cardinality,
      },
    };
    const group = `schema-hide:${node.id}:${Date.now()}`;
    const result = isDefinition
      ? removeSchemaDefinition(editor, node.id, { group })
      : removeSchemaProperty(editor, node.id, { group });
    if (!result.ok) {
      report(e(result));
      return;
    }
    setInactive(prev => [
      ...prev.filter(item => !(item.ownerDocId === entry.ownerDocId && item.mapKey === entry.mapKey && item.name === entry.name)),
      entry,
    ]);
    setSelectedKey(`inactive:${entry.id}`);
  };

  /** Возвращает неактивный элемент в JSON (Specified установлен) из сессионного снимка. */
  const restoreInactive = (entry: InactiveEntry) => {
    const owner = editor.getNode(entry.ownerDocId);
    if (!owner) {
      report(t('schema.error.ownerNotFound'));
      return;
    }
    const group = `schema-restore:${entry.id}:${Date.now()}`;
    const history = { group };
    const existingMap = owner.children.find(child => child.key === entry.mapKey);
    let propertyId: string | null = null;
    if (existingMap && existingMap.kind === 'object') {
      const next = entry.nextKey ? existingMap.children.find(child => child.key === entry.nextKey) : undefined;
      const inserted = editor.insertRawChild(existingMap.id, entry.name, entry.rawValue, { ...history, beforeId: next?.id });
      if (!inserted.ok) {
        report(e(inserted));
        return;
      }
      propertyId = inserted.value.id;
    } else {
      let value: unknown;
      try {
        value = JSON.parse(entry.rawValue);
      } catch {
        const snapshotEditor = createEditor({ text: entry.rawValue, format: 'auto' });
        const snapshotRoot = snapshotEditor.getRows()[0];
        if (!snapshotRoot) {
          report(t('schema.error.snapshotUnreadable'));
          return;
        }
        value = plainValueOf(snapshotRoot);
      }
      const created = editor.insertRawChild(owner.id, entry.mapKey, JSON.stringify({ [entry.name]: value }), history);
      if (!created.ok) {
        report(e(created));
        return;
      }
      const mapId = created.value.id;
      propertyId = editor.getNode(mapId)?.children.find(child => child.key === entry.name)?.id ?? null;
    }
    if (!propertyId) {
      report(t('schema.error.restoreFailed'));
      return;
    }
    if (entry.required) {
      const required = editor.setRequired(propertyId, true, history);
      if (!required.ok) {
        report(e(required));
        return;
      }
    }
    setInactive(prev => prev.filter(item => item.id !== entry.id));
    setSelectedKey(propertyId);
  };

  /** Выбирает узел по docId (например, из Overview) и центрирует его. */
  const selectByDocId = (docId: string): void => {
    const node = graph.nodes.find(item => item.docId === docId && item.external === null);
    if (!node) return;
    setSelectedKey(node.key);
    centerOn(node.id);
  };

  const addPropertyTo = (parent: SchemaGraphNode): void => {
    if (!editable) return;
    const result = addSchemaProperty(editor, parent.docId);
    if (!result.ok) {
      report(e(result));
      return;
    }
    setSelectedKey(result.value.id);
    setBanner(null);
  };

  const addItemsTo = (parent: SchemaGraphNode): void => {
    if (!editable) return;
    const result = addSchemaItems(editor, parent.docId);
    if (!result.ok) {
      report(e(result));
      return;
    }
    setSelectedKey(result.value.id);
  };

  const addExternal = async (): Promise<void> => {
    if (!onAddExternalSchema) return;
    try {
      const file = await onAddExternalSchema();
      if (!file) return;
      const parsed = createEditor({ text: file.text, format: 'auto' });
      if (!parsed.valid || !parsed.getRows()[0]) {
        report(t('schema.error.externalUnreadable', { name: file.name }));
        return;
      }
      setExternals(prev => [...prev.filter(ext => ext.name !== file.name), { name: file.name, path: file.path ?? null, text: file.text }]);
    } catch (error) {
      report(error instanceof Error ? error.message : String(error));
    }
  };

  const refreshExternal = async (ext: ExternalSchema): Promise<void> => {
    if (!onRefreshExternalSchema) return;
    try {
      const file = await onRefreshExternalSchema(ext.name, ext.path ?? null);
      if (!file) return;
      const parsed = createEditor({ text: file.text, format: 'auto' });
      if (!parsed.valid || !parsed.getRows()[0]) {
        report(t('schema.error.externalUnreadable', { name: file.name }));
        return;
      }
      setExternals(prev => prev.map(item => (item.name === ext.name ? { ...item, text: file.text } : item)));
    } catch (error) {
      report(error instanceof Error ? error.message : String(error));
    }
  };

  if (graph.nodes.length === 0) {
    return (
      <div className="jte-schema-diagram jte-schema-empty" style={{ height }}>
        {t('schema.empty')}
      </div>
    );
  }

  const unresolvedExternalRefs = Array.from(
    new Set(
      graph.nodes
        .filter(node => node.kind === 'ref' && node.ref && !node.ref.startsWith('#/') && !node.refTarget)
        .map(node => node.ref as string),
    ),
  );
  const schemaCurrentUri = schemaUriOf(root);
  const supportedVersion = versionName;

  return (
    <div className="jte-schema-diagram" style={{ height }}>
      <div className="jte-schema-toolbar" role="toolbar" aria-label={t('schema.toolbar')}>
        <button type="button" className="jte-tool" onClick={fit}>
          {t('schema.fit')}
        </button>
        <button type="button" className="jte-tool" onClick={() => manualZoom(z => Math.min(MAX_ZOOM, z * 1.2))} aria-label={t('schema.zoomIn')}>
          +
        </button>
        <button type="button" className="jte-tool" onClick={() => manualZoom(z => Math.max(MIN_ZOOM, z / 1.2))} aria-label={t('schema.zoomOut')}>
          −
        </button>
        <span className="jte-schema-zoom">{Math.round(zoom * 100)}%</span>
        {onExportSvg && (
          <button type="button" className="jte-tool" onClick={exportSvg}>
            {t('schema.saveSvg')}
          </button>
        )}
        <button
          type="button"
          className="jte-tool"
          aria-pressed={display.showDetails}
          onClick={() => changeSettings({ ...display, showDetails: !display.showDetails })}
        >
          {t('schema.details')}
        </button>
        {editable && (
          <button
            type="button"
            className="jte-tool"
            aria-pressed={display.placeholders}
            onClick={() => changeSettings({ ...display, placeholders: !display.placeholders })}
          >
            {t('schema.placeholders')}
          </button>
        )}
        <button type="button" className="jte-tool" onClick={() => setSettingsOpen(true)}>
          {t('schema.settings')}
        </button>
        <input
          type="search"
          className="jte-schema-search"
          placeholder={t('schema.find')}
          aria-label={t('schema.find')}
          value={query}
          onChange={event => setQuery(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter') search();
          }}
        />
        {query.trim() !== '' && (
          <span className="jte-schema-hits">
            {t('schema.matches', { count: matches.length })}
          </span>
        )}
      </div>

      {banner && (
        <div className="jte-schema-banner" role="alert">
          <span>{banner}</span>
          <button type="button" className="jte-tool" onClick={() => setBanner(null)}>
            {t('common.ok')}
          </button>
        </div>
      )}
      {isSchema && supportedVersion === null && (
        <div className="jte-schema-banner" role="status">
          <span>
            {schemaCurrentUri ? t('schema.version.unsupported', { uri: schemaCurrentUri }) : t('schema.version.missing')}
          </span>
        </div>
      )}

      <div className="jte-schema-body">
        {isSchema && (
          <aside className="jte-schema-overview" aria-label={t('schema.overview')}>
            <div className="jte-schema-overview-head">
              <h4>{t('schema.overview.short')}</h4>
              <div className="jte-schema-overview-modes" role="group" aria-label={t('schema.overview.mode')}>
                <button
                  type="button"
                  className="jte-tool"
                  aria-pressed={overviewMode === 'tree'}
                  onClick={() => setOverviewMode('tree')}
                >
                  {t('schema.overview.tree')}
                </button>
                <button
                  type="button"
                  className="jte-tool"
                  aria-pressed={overviewMode === 'table'}
                  onClick={() => setOverviewMode('table')}
                >
                  {t('schema.overview.table')}
                </button>
              </div>
            </div>
            {root && (
              <label className="jte-schema-version">
                <span>{t('schema.version.title')}</span>
                <select
                  className="jte-schema-select"
                  aria-label={t('schema.version.title')}
                  value={supportedVersion ?? ''}
                  disabled={readOnly || !editor.valid}
                  onChange={event => {
                    if (!event.target.value) return;
                    const result = setSchemaVersion(editor, event.target.value as SchemaVersion);
                    if (!result.ok) report(e(result));
                  }}
                >
                  {supportedVersion === null && <option value="">{schemaCurrentUri ?? t('schema.version.unknown')}</option>}
                  <option value="draft-07">draft-07</option>
                  <option value="2019-09">2019-09</option>
                  <option value="2020-12">2020-12</option>
                </select>
              </label>
            )}
            {overviewMode === 'tree' ? (
              <div className="jte-schema-overview-tree">
                <section className="jte-schema-overview-section">
                  <h5>definitions</h5>
                  {graph.definitions.filter(entry => entry.keyword === 'definitions' || entry.keyword === '$defs').length === 0 ? (
                    <span className="jte-schema-overview-empty">—</span>
                  ) : (
                    graph.definitions
                      .filter(entry => entry.keyword === 'definitions' || entry.keyword === '$defs')
                      .map(entry => {
                        const node = graph.nodes.find(item => item.docId === entry.docId && item.external === null);
                        return (
                          <button
                            key={`${entry.keyword}:${entry.name}`}
                            type="button"
                            className="jte-schema-overview-item"
                            disabled={!node}
                            onClick={() => selectByDocId(entry.docId)}
                          >
                            {entry.name}
                          </button>
                        );
                      })
                  )}
                </section>
                <section className="jte-schema-overview-section">
                  <h5>resourceDefinitions</h5>
                  {graph.definitions.filter(entry => entry.keyword === 'resourceDefinitions').length === 0 ? (
                    <span className="jte-schema-overview-empty">—</span>
                  ) : (
                    graph.definitions
                      .filter(entry => entry.keyword === 'resourceDefinitions')
                      .map(entry => {
                        const node = graph.nodes.find(item => item.docId === entry.docId && item.external === null);
                        return (
                          <button
                            key={entry.name}
                            type="button"
                            className="jte-schema-overview-item"
                            disabled={!node}
                            onClick={() => selectByDocId(entry.docId)}
                          >
                            {entry.name}
                          </button>
                        );
                      })
                  )}
                </section>
                <section className="jte-schema-overview-section">
                  <h5>{t('schema.overview.external')}</h5>
                  {externals.length === 0 && unresolvedExternalRefs.length === 0 && (
                    <span className="jte-schema-overview-empty">—</span>
                  )}
                  {externals.map(ext => {
                    const externalEditor = externalContext.editors.find(item => item.ext.name === ext.name)?.editor;
                    const externalRoot = externalEditor?.getRows()[0] ?? null;
                    const defs: { id: string; name: string }[] = [];
                    if (externalRoot) {
                      for (const mapKey of ['definitions', '$defs', 'resourceDefinitions']) {
                        const map = externalRoot.children.find(child => child.key === mapKey);
                        if (map && map.kind === 'object') {
                          for (const entry of map.children) if (entry.key !== null) defs.push({ id: entry.id, name: entry.key });
                        }
                      }
                    }
                    return (
                      <details key={ext.name} className="jte-schema-external" open>
                        <summary>
                          <span>{ext.name}</span>
                          {onRefreshExternalSchema && (
                            <button
                              type="button"
                              className="jte-tool"
                              aria-label={t('schema.overview.refreshName', { name: ext.name })}
                              onClick={event => {
                                event.preventDefault();
                                event.stopPropagation();
                                void refreshExternal(ext);
                              }}
                            >
                              {t('common.refresh')}
                            </button>
                          )}
                        </summary>
                        {defs.length === 0 ? (
                          <span className="jte-schema-overview-empty">—</span>
                        ) : (
                          defs.map(def => {
                            const key = `${ext.name}::${def.id}`;
                            const node = byKey.get(key);
                            return node ? (
                              <button
                                key={key}
                                type="button"
                                className="jte-schema-overview-item"
                                onClick={() => {
                                  setSelectedKey(key);
                                  centerOn(node.id);
                                }}
                              >
                                {def.name}
                              </button>
                            ) : (
                              <span key={key} className="jte-schema-overview-item jte-schema-overview-text">
                                {def.name}
                              </span>
                            );
                          })
                        )}
                      </details>
                    );
                  })}
                  {unresolvedExternalRefs.map(ref => (
                    <span key={ref} className="jte-schema-external-ref" title={t('schema.overview.notLoaded')}>
                      {ref}
                    </span>
                  ))}
                  {onAddExternalSchema && (
                    <button
                      type="button"
                      className="jte-tool jte-schema-add-external"
                      onClick={() => void addExternal()}
                    >
                      {t('schema.overview.addExternal')}
                    </button>
                  )}
                </section>
              </div>
            ) : (
              <div className="jte-schema-overview-table-wrap">
                <table className="jte-schema-overview-table" aria-label={t('schema.overview.definitions')}>
                  <thead>
                    <tr>
                      <th>{t('schema.overview.name')}</th>
                      <th>{t('schema.overview.comment')}</th>
                      <th>{t('schema.overview.type')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {graph.definitions.map(entry => {
                      const docNode = editor.getNode(entry.docId);
                      const info = docNode ? readSchemaKeywords(docNode) : null;
                      const node = graph.nodes.find(item => item.docId === entry.docId && item.external === null);
                      return (
                        <tr key={`${entry.keyword}:${entry.name}`}>
                          <td>
                            <button
                              type="button"
                              className="jte-schema-overview-item"
                              disabled={!node}
                              onClick={() => selectByDocId(entry.docId)}
                            >
                              {entry.name}
                            </button>
                          </td>
                          <td>{info?.title ?? info?.description ?? ''}</td>
                          <td>{info?.declaredType ?? ''}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </aside>
        )}

        <svg
          ref={svgRef}
          className="jte-schema-canvas"
          role="img"
          aria-label={t('schema.diagram')}
          onMouseDown={onMouseDown}
          onMouseMove={onMouseMove}
          onMouseUp={onMouseUp}
          onMouseLeave={onMouseUp}
          onWheel={onWheel}
        >
          <g transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`}>
            {/* Рамки групп. */}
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

            {/* Связи: ортогональные линии и стрелки (для $ref — цветные). */}
            {layout.edges.map((edge, index) => {
              const dim =
                highlightedNode !== null && !(related.has(edge.from) && (related.has(edge.to) || related.has(edge.from)));
              const points = edge.points.map(point => `${point.x},${point.y}`).join(' ');
              const last = edge.points[edge.points.length - 1];
              const prev = edge.points[edge.points.length - 2];
              const isRef = edge.kind === 'ref';
              const classNames = [
                'jte-schema-edge',
                `jte-schema-edge-${edge.kind}`,
                dim ? 'jte-schema-edge-dim' : '',
              ]
                .filter(Boolean)
                .join(' ');
              const arrowClass = `jte-schema-arrow${isRef ? ' jte-schema-arrow-ref' : ''}${dim ? ' jte-schema-edge-dim' : ''}`;
              let arrow = null;
              if (last && prev) {
                if (edge.kind === 'ref') {
                  // Стрелка $ref направлена от ссылки к определению.
                  const dx = last.x - prev.x;
                  const dy = last.y - prev.y;
                  const length = Math.hypot(dx, dy) || 1;
                  const ux = dx / length;
                  const uy = dy / length;
                  const px = -uy;
                  const py = ux;
                  arrow = (
                    <polygon
                      className={arrowClass}
                      points={`${last.x},${last.y} ${last.x - 7 * ux + 4 * px},${last.y - 7 * uy + 4 * py} ${last.x - 7 * ux - 4 * px},${last.y - 7 * uy - 4 * py}`}
                    />
                  );
                } else if (Math.abs(last.x - prev.x) < 0.5) {
                  arrow = (
                    <polygon
                      className={arrowClass}
                      points={`${last.x},${last.y} ${last.x - 4},${last.y - 6} ${last.x + 4},${last.y - 6}`}
                    />
                  );
                } else {
                  const dir = last.x >= prev.x ? 1 : -1;
                  arrow = (
                    <polygon
                      className={arrowClass}
                      points={`${last.x},${last.y} ${last.x - 6 * dir},${last.y - 4} ${last.x - 6 * dir},${last.y + 4}`}
                    />
                  );
                }
              }
              return (
                <g key={`edge-${index}`}>
                  <polyline points={points} className={classNames} />
                  {arrow}
                </g>
              );
            })}

            {/* Заголовки раскрытых групп (рамка группы уже нарисована выше). */}
            {layout.groups.map(group => {
              const data = byId.get(group.id);
              if (!data) return null;
              const isSelected = selectedKey === data.key;
              const dim = highlightedNode !== null && !related.has(data.id);
              const classNames = [
                'jte-schema-node',
                'jte-schema-node-header',
                typeClass(data),
                isSelected ? 'jte-schema-selected' : '',
                dim ? 'jte-schema-dim' : '',
                data.isProperty && data.required ? 'jte-schema-required' : '',
                data.isProperty && !data.required ? 'jte-schema-optional' : '',
              ]
                .filter(Boolean)
                .join(' ');
              const displayName = `${data.name}${data.required ? ' *' : ''}`;
              const detailsSuffix =
                display.showDetails && data.constraints.length > 0 ? ` · ${data.constraints.join(', ')}` : '';
              const badge = badgeType(data);
              return (
                <g
                  key={`header-${group.id}`}
                  className={classNames}
                  onClick={event => {
                    event.stopPropagation();
                    setSelectedKey(data.key);
                  }}
                  onMouseEnter={() => setHoveredKey(data.key)}
                  onMouseLeave={() => setHoveredKey(current => (current === data.key ? null : current))}
                >
                  <rect x={group.x} y={group.y} width={group.width} height={GROUP_HEADER} rx={4} />
                  <text x={group.x + 10} y={group.y + 16} className="jte-schema-name jte-schema-group-label">
                    {displayName}
                    {data.cardinality ? ` ${data.cardinality}` : ''}
                    {detailsSuffix}
                  </text>
                  {display.showDetails && (
                    <g
                      className="jte-schema-badge-group"
                      x={group.x + group.width - 28}
                      y={group.y + 4}
                    >
                      {badge && (
                        <TypeBadge
                          x={group.x + group.width - 28}
                          y={group.y + 4}
                          typeKey={badge.key}
                          label={badge.label}
                          textAnchor="end"
                        />
                      )}
                    </g>
                  )}
                  <g
                    className="jte-schema-collapse"
                    role="button"
                    aria-label={t('schema.group.collapse')}
                    onClick={event => {
                      event.stopPropagation();
                      toggleCollapse(data.key);
                    }}
                  >
                    <rect
                      className="jte-schema-collapse-hit"
                      x={group.x + group.width - 28}
                      y={group.y}
                      width={28}
                      height={GROUP_HEADER}
                    />
                    <rect x={group.x + group.width - 20} y={group.y + 3} width={16} height={16} rx={3} />
                    <text x={group.x + group.width - 12} y={group.y + 15} textAnchor="middle">
                      −
                    </text>
                  </g>
                  {data.enumValues.length > 0 && <title>{enumTitle(data.enumValues)}</title>}
                </g>
              );
            })}

            {/* Карточки. */}
            {layout.nodes.map(node => {
              const data = byId.get(node.id);
              if (!data) return null;
              const card = schemaCardLayout(data, display);
              const isInactive = data.key.startsWith('inactive:');
              const dim = highlightedNode !== null && !related.has(data.id);
              const isSelected = selectedKey === data.key;
              const classNames = [
                'jte-schema-node',
                typeClass(data),
                isSelected ? 'jte-schema-selected' : '',
                dim ? 'jte-schema-dim' : '',
                isInactive ? 'jte-schema-inactive' : '',
                data.isProperty && data.required ? 'jte-schema-required' : '',
                data.isProperty && !data.required ? 'jte-schema-optional' : '',
              ]
                .filter(Boolean)
                .join(' ');
              const displayName = `${data.name}${data.required ? ' *' : ''}`;
              const select = (event: React.MouseEvent) => {
                event.stopPropagation();
                setSelectedKey(data.key);
              };
              const collapseButton = data.isGroup ? (
                <g
                  className="jte-schema-collapse"
                  role="button"
                  aria-label={effectiveCollapsed.has(data.key) || node.collapsed ? t('schema.group.expand') : t('schema.group.collapse')}
                  onClick={event => {
                    event.stopPropagation();
                    toggleCollapse(data.key);
                  }}
                >
                  <rect
                    className="jte-schema-collapse-hit"
                    x={node.x + node.width - 28}
                    y={node.y}
                    width={28}
                    height={28}
                  />
                  <rect x={node.x + node.width - 20} y={node.y + 3} width={16} height={16} rx={3} />
                  <text x={node.x + node.width - 12} y={node.y + 15} textAnchor="middle">
                    {effectiveCollapsed.has(data.key) || node.collapsed ? '+' : '−'}
                  </text>
                </g>
              ) : null;

              const descriptionStart = node.y + card.baseHeight + CARD_DESC_GAP + CARD_DESC_ASCENT;
              const badge = badgeType(data);
              const badgeLabel = badge ? (badge.label === 'ref' ? t('schema.node.ref') : badge.label === 'any' ? t('schema.node.noType') : badge.label === 'schema' ? t('schema.node.schema') : badge.label) : schemaCardTypeLabel(data);
              return (
                <g
                  key={`node-${node.id}`}
                  className={classNames}
                  onClick={select}
                  onMouseEnter={() => setHoveredKey(data.key)}
                  onMouseLeave={() => setHoveredKey(current => (current === data.key ? null : current))}
                  data-inactive={isInactive ? 'true' : undefined}
                >
                  <rect x={node.x} y={node.y} width={node.width} height={node.height} rx={4} />
                  <text x={node.x + 10} y={node.y + CARD_NAME_Y} className="jte-schema-name">
                    {displayName}
                  </text>
                  {isInactive && (
                    <text x={node.x + node.width - 10} y={node.y + 16} textAnchor="end" className="jte-schema-inactive-tag">
                      {t('schema.node.inactive')}
                    </text>
                  )}
                  {card.showDetails && card.typeLine !== null && badge && (
                    <TypeBadge x={node.x + 10} y={node.y + CARD_TYPE_Y - 11} typeKey={badge.key} label={badgeLabel} />
                  )}
                  {card.showDetails && badge && data.cardinality && (
                    <text x={node.x + 10 + badgeWidth(badgeLabel) + 5} y={node.y + CARD_TYPE_Y} className="jte-schema-type">
                      {data.cardinality}
                    </text>
                  )}
                  {data.ref && (
                    <text
                      x={node.x + 10}
                      y={node.y + CARD_DETAIL_Y}
                      className="jte-schema-ref-line"
                    >
                      → {data.ref}
                    </text>
                  )}
                  {card.showDetails &&
                    card.detailLines.map((line, index) => (
                      <text
                        key={`detail-${index}`}
                        x={node.x + 10}
                        y={node.y + CARD_DETAIL_Y + index * CARD_DETAIL_STEP}
                        className="jte-schema-line"
                      >
                        {line}
                      </text>
                    ))}
                  {card.descriptionLines.map((line, index) => (
                    <text
                      key={`desc-${index}`}
                      x={node.x + 10}
                      y={descriptionStart + index * CARD_DESC_STEP}
                      className="jte-schema-description"
                    >
                      {line}
                    </text>
                  ))}
                  {collapseButton}
                  {data.enumValues.length > 0 && <title>{enumTitle(data.enumValues)}</title>}
                </g>
              );
            })}

            {/* Плейсхолдеры добавления. */}
            {layout.placeholders.map(placeholder => {
              const parent = byId.get(placeholder.parentId);
              if (!parent) return null;
              const isProperty = placeholder.kind === 'property';
              const label = isProperty ? t('schema.placeholder.property') : t('schema.placeholder.items');
              return (
                <g
                  key={`placeholder-${placeholder.parentId}-${placeholder.kind}`}
                  className="jte-schema-placeholder"
                  role="button"
                  tabIndex={0}
                  aria-label={isProperty ? t('schema.placeholder.addProperty') : t('schema.placeholder.addItems')}
                  onClick={event => {
                    event.stopPropagation();
                    if (isProperty) addPropertyTo(parent);
                    else addItemsTo(parent);
                  }}
                  onKeyDown={event => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      if (isProperty) addPropertyTo(parent);
                      else addItemsTo(parent);
                    }
                  }}
                >
                  <rect
                    x={placeholder.x}
                    y={placeholder.y}
                    width={placeholder.width}
                    height={placeholder.height}
                    rx={4}
                  />
                  <text x={placeholder.x + 10} y={placeholder.y + 20} className="jte-schema-placeholder-text">
                    {label}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>

        {selectedInactive ? (
          <InactiveInspector entry={selectedInactive} editable={editable} onRestore={() => restoreInactive(selectedInactive)} />
        ) : selectedNode ? (
          editable && selectedDoc && !selectedNode.external && selectedDoc.kind === 'object' ? (
            <SchemaInspector
              key={selectedNode.id}
              editor={editor}
              docId={selectedNode.docId}
              graphNode={selectedNode}
              editable={editable}
              onError={message => report(message)}
              onShowText={onShowText}
              onRenamed={newId => setSelectedKey(newId)}
              onDeleted={() => setSelectedKey(null)}
              onHide={hideSelected}
            />
          ) : (
            <ReadOnlyProperties node={selectedNode} onShowText={onShowText} />
          )
        ) : null}
      </div>

      <SchemaSettingsDialog
        open={settingsOpen}
        settings={display}
        onChange={changeSettings}
        onClose={() => setSettingsOpen(false)}
        onLoadProfile={onLoadProfile}
        onSaveProfile={onSaveProfile}
        onError={message => report(message)}
      />
    </div>
  );
}

export { SchemaDiagramRoot as SchemaDiagram } from './SchemaDiagramRoot.js';
