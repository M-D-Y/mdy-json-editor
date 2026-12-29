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
  /** Переход к месту в тексте при выборе узла или кнопке Show in text. */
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
  return (
    <aside className="jte-schema-props" aria-label="Node properties">
      <h3>{node.name}</h3>
      <dl>
        <dt>Type</dt>
        <dd>{schemaCardTypeLabel(node)}</dd>
        {node.cardinality && (
          <>
            <dt>Cardinality</dt>
            <dd>{node.cardinality}</dd>
          </>
        )}
        {node.constraints.length > 0 && (
          <>
            <dt>Constraints</dt>
            <dd>{node.constraints.join(', ')}</dd>
          </>
        )}
        {node.enumValues.length > 0 && (
          <>
            <dt>Enum</dt>
            <dd>{enumTitle(node.enumValues)}</dd>
          </>
        )}
        {node.hasDefault && (
          <>
            <dt>Default</dt>
            <dd>{node.defaultValue === null ? 'null' : String(node.defaultValue)}</dd>
          </>
        )}
        {node.description && (
          <>
            <dt>Description</dt>
            <dd>{node.description}</dd>
          </>
        )}
        <dt>Path</dt>
        <dd className="jte-schema-path">{node.schemaPath.join('.')}</dd>
      </dl>
      <button type="button" className="jte-tool" onClick={() => onShowText?.(node.schemaPath)}>
        Show in text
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
  return (
    <aside className="jte-schema-props jte-schema-inspector jte-schema-inspector-inactive" aria-label="Node properties">
      <div className="jte-schema-inspector-head">
        <h3>
          {entry.name} <span className="jte-schema-inactive-tag">inactive</span>
        </h3>
      </div>
      <p className="jte-schema-inactive-note">
        Not included in the JSON document. Parameters are kept for this session only.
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
        <span>Specified</span>
      </label>
      <section className="jte-schema-section" aria-label="Details">
        <h4>Details</h4>
        <dl>
          <dt>Name</dt>
          <dd>{entry.name}</dd>
          <dt>Type</dt>
          <dd>{entry.preview.type ?? 'any'}</dd>
          {entry.preview.description && (
            <>
              <dt>Description</dt>
              <dd>{entry.preview.description}</dd>
            </>
          )}
        </dl>
      </section>
      {entry.preview.constraints.length > 0 && (
        <section className="jte-schema-section" aria-label="Constraints">
          <h4>Constraints</h4>
          <dl>
            <dt>Constraints</dt>
            <dd>{entry.preview.constraints.join(', ')}</dd>
          </dl>
        </section>
      )}
    </aside>
  );
}

/** Диаграмма схемы: Design View для JSON Schema; для OpenAPI и без прав — просмотр. */
export function SchemaDiagram({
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
  const root = editor.getRows()[0] ?? null;
  const docKind = editor.documentKind.kind;
  const isSchema = docKind === 'json-schema';
  const versionName: SchemaVersion | null = isSchema ? schemaVersionOfRoot(root) : null;
  const editable = !readOnly && isSchema && editor.valid && versionName !== null;

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [collapsedKeys, setCollapsedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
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

  const visibleInactive = useMemo(() => inactive.filter(entry => !inactiveEntryPresent(editor, entry)), [inactive, editor, version]);
  const graph = useMemo(() => graphWithInactive(baseGraph, visibleInactive), [baseGraph, visibleInactive]);

  const collapsedIds = useMemo(
    () => new Set(graph.nodes.filter(node => collapsedKeys.has(node.key)).map(node => node.id)),
    [graph, collapsedKeys],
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

  const related = useMemo(() => {
    const out = new Set<string>();
    if (!selectedNode) return out;
    out.add(selectedNode.id);
    for (const edge of graph.edges) {
      if (edge.from === selectedNode.id) out.add(edge.to);
      if (edge.to === selectedNode.id) out.add(edge.from);
    }
    return out;
  }, [graph, selectedNode]);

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
    if (ancestors.length > 0) {
      setCollapsedKeys(prev => {
        if (!ancestors.some(key => prev.has(key))) return prev;
        const next = new Set(prev);
        for (const key of ancestors) next.delete(key);
        return next;
      });
    }
    setSelectedKey(first.key);
    centerOn(first.id);
  };

  /** Вписать диаграмму в область. */
  const fit = useCallback(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const box = svg.getBoundingClientRect();
    if (!box.width || !box.height || !layout.width || !layout.height) return;
    const scale = Math.min(box.width / (layout.width + 40), box.height / (layout.height + 40), MAX_ZOOM);
    const nextZoom = Math.max(MIN_ZOOM, scale);
    setZoom(nextZoom);
    const minX = Math.min(0, ...layout.nodes.map(node => node.x), ...layout.groups.map(group => group.x));
    const minY = Math.min(0, ...layout.nodes.map(node => node.y), ...layout.groups.map(group => group.y));
    setPan({ x: 20 - minX * nextZoom, y: 20 - minY * nextZoom });
  }, [layout]);

  // Автоматически вписываем при открытии/смене документа, но не на каждую правку.
  useEffect(() => {
    if (fittedEditorRef.current === editor) return;
    fittedEditorRef.current = editor;
    fit();
  }, [editor, fit]);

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
      report(result.error);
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
      report('Owner schema not found');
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
        report(inserted.error);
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
          report('The inactive snapshot cannot be read');
          return;
        }
        value = plainValueOf(snapshotRoot);
      }
      const created = editor.insertRawChild(owner.id, entry.mapKey, JSON.stringify({ [entry.name]: value }), history);
      if (!created.ok) {
        report(created.error);
        return;
      }
      const mapId = created.value.id;
      propertyId = editor.getNode(mapId)?.children.find(child => child.key === entry.name)?.id ?? null;
    }
    if (!propertyId) {
      report('The element could not be restored');
      return;
    }
    if (entry.required) {
      const required = editor.setRequired(propertyId, true, history);
      if (!required.ok) {
        report(required.error);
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
      report(result.error);
      return;
    }
    setSelectedKey(result.value.id);
    setBanner(null);
  };

  const addItemsTo = (parent: SchemaGraphNode): void => {
    if (!editable) return;
    const result = addSchemaItems(editor, parent.docId);
    if (!result.ok) {
      report(result.error);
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
        report(`${file.name}: cannot read the external schema`);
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
        report(`${file.name}: cannot read the external schema`);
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
        This document is not a JSON Schema. Open a schema to see the diagram.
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
        <button
          type="button"
          className="jte-tool"
          aria-pressed={display.showDetails}
          onClick={() => changeSettings({ ...display, showDetails: !display.showDetails })}
        >
          Details
        </button>
        {editable && (
          <button
            type="button"
            className="jte-tool"
            aria-pressed={display.placeholders}
            onClick={() => changeSettings({ ...display, placeholders: !display.placeholders })}
          >
            Placeholders
          </button>
        )}
        <button type="button" className="jte-tool" onClick={() => setSettingsOpen(true)}>
          Settings
        </button>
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

      {banner && (
        <div className="jte-schema-banner" role="alert">
          <span>{banner}</span>
          <button type="button" className="jte-tool" onClick={() => setBanner(null)}>
            OK
          </button>
        </div>
      )}
      {isSchema && supportedVersion === null && (
        <div className="jte-schema-banner" role="status">
          <span>
            {schemaCurrentUri ? `Schema version "${schemaCurrentUri}" is not supported for editing. ` : 'The schema version is not specified. '}
            Choose draft-07, 2019-09 or 2020-12 to edit.
          </span>
        </div>
      )}

      <div className="jte-schema-body">
        {isSchema && (
          <aside className="jte-schema-overview" aria-label="Schema overview">
            <div className="jte-schema-overview-head">
              <h4>Overview</h4>
              <div className="jte-schema-overview-modes" role="group" aria-label="Overview mode">
                <button
                  type="button"
                  className="jte-tool"
                  aria-pressed={overviewMode === 'tree'}
                  onClick={() => setOverviewMode('tree')}
                >
                  Tree
                </button>
                <button
                  type="button"
                  className="jte-tool"
                  aria-pressed={overviewMode === 'table'}
                  onClick={() => setOverviewMode('table')}
                >
                  Table
                </button>
              </div>
            </div>
            {root && (
              <label className="jte-schema-version">
                <span>Document Schema Version</span>
                <select
                  className="jte-schema-select"
                  aria-label="Document Schema Version"
                  value={supportedVersion ?? ''}
                  disabled={readOnly || !editor.valid}
                  onChange={event => {
                    if (!event.target.value) return;
                    const result = setSchemaVersion(editor, event.target.value as SchemaVersion);
                    if (!result.ok) report(result.error);
                  }}
                >
                  {supportedVersion === null && <option value="">{schemaCurrentUri ?? 'not specified'}</option>}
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
                  <h5>External Schemas</h5>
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
                              aria-label={`Refresh ${ext.name}`}
                              onClick={event => {
                                event.preventDefault();
                                event.stopPropagation();
                                void refreshExternal(ext);
                              }}
                            >
                              Refresh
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
                    <span key={ref} className="jte-schema-external-ref" title="Not loaded">
                      {ref}
                    </span>
                  ))}
                  {onAddExternalSchema && (
                    <button
                      type="button"
                      className="jte-tool jte-schema-add-external"
                      onClick={() => void addExternal()}
                    >
                      Add New Schema
                    </button>
                  )}
                </section>
              </div>
            ) : (
              <div className="jte-schema-overview-table-wrap">
                <table className="jte-schema-overview-table" aria-label="Definitions overview">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Comment</th>
                      <th>Type</th>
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
          aria-label="Schema diagram"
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

            {/* Связи. */}
            {layout.edges.map((edge, index) => {
              const dim = selectedNode !== null && !(related.has(edge.from) && related.has(edge.to));
              const points = edge.points.map(point => `${point.x},${point.y}`).join(' ');
              return (
                <polyline
                  key={`edge-${index}`}
                  points={points}
                  className={`jte-schema-edge jte-schema-edge-${edge.kind}${dim ? ' jte-schema-dim' : ''}`}
                />
              );
            })}

            {/* Заголовки раскрытых групп (рамка группы уже нарисована выше). */}
            {layout.groups.map(group => {
              const data = byId.get(group.id);
              if (!data) return null;
              const isSelected = selectedKey === data.key;
              const dim = selectedNode !== null && !related.has(data.id);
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
              return (
                <g
                  key={`header-${group.id}`}
                  className={classNames}
                  onClick={event => {
                    event.stopPropagation();
                    setSelectedKey(data.key);
                  }}
                >
                  <rect x={group.x} y={group.y} width={group.width} height={GROUP_HEADER} rx={4} />
                  <text x={group.x + 10} y={group.y + 16} className="jte-schema-name jte-schema-group-label">
                    {displayName}
                    {data.cardinality ? ` ${data.cardinality}` : ''}
                    {detailsSuffix}
                  </text>
                  {display.showDetails && (
                    <text
                      x={group.x + group.width - 28}
                      y={group.y + 16}
                      textAnchor="end"
                      className="jte-schema-type"
                    >
                      {schemaCardTypeLabel(data)}
                    </text>
                  )}
                  <g
                    className="jte-schema-collapse"
                    role="button"
                    aria-label="Collapse group"
                    onClick={event => {
                      event.stopPropagation();
                      toggleCollapse(data.key);
                    }}
                  >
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
              const dim = selectedNode !== null && !related.has(data.id);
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
                  aria-label={collapsedKeys.has(data.key) || node.collapsed ? 'Expand group' : 'Collapse group'}
                  onClick={event => {
                    event.stopPropagation();
                    toggleCollapse(data.key);
                  }}
                >
                  <rect x={node.x + node.width - 20} y={node.y + 3} width={16} height={16} rx={3} />
                  <text x={node.x + node.width - 12} y={node.y + 15} textAnchor="middle">
                    {collapsedKeys.has(data.key) || node.collapsed ? '+' : '−'}
                  </text>
                </g>
              ) : null;

              const descriptionStart = node.y + card.baseHeight + CARD_DESC_GAP + CARD_DESC_ASCENT;
              return (
                <g
                  key={`node-${node.id}`}
                  className={classNames}
                  onClick={select}
                  data-inactive={isInactive ? 'true' : undefined}
                >
                  <rect x={node.x} y={node.y} width={node.width} height={node.height} rx={4} />
                  <text x={node.x + 10} y={node.y + CARD_NAME_Y} className="jte-schema-name">
                    {displayName}
                  </text>
                  {isInactive && (
                    <text x={node.x + node.width - 10} y={node.y + 16} textAnchor="end" className="jte-schema-inactive-tag">
                      inactive
                    </text>
                  )}
                  {card.showDetails && card.typeLine !== null && (
                    <text x={node.x + 10} y={node.y + CARD_TYPE_Y} className="jte-schema-type">
                      {card.typeLine}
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
              const label = isProperty ? 'Add Property' : 'Add Items';
              return (
                <g
                  key={`placeholder-${placeholder.parentId}-${placeholder.kind}`}
                  className="jte-schema-placeholder"
                  role="button"
                  tabIndex={0}
                  aria-label={label}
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
                    + {label}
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
