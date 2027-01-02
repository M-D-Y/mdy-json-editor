// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { formatPath } from '@mdy-json-editor/core/document/path';
import { scalarToken } from '@mdy-json-editor/core/editor/schema';
import type { DocNode } from '@mdy-json-editor/core/document/types';
import type { EditorModel } from '@mdy-json-editor/core/editor/editor';
import type { SchemaPropertyInfo } from '@mdy-json-editor/core/editor/schema';
import { applyEdit, uniqueKey } from './editing.js';
import { ArrayTable, arrayFields, VALUE_COLUMN, type ArrayTableHandle } from './ArrayTable.js';
import { CellEditor } from './CellEditor.js';
import { collapsedPreviewOf, displayKey, displayType, displayValue } from './format.js';
import { useEditor } from './useEditor.js';
import { useT } from './i18n.js';

export type ColumnId = 'key' | 'type' | 'value' | 'actions' | 'required' | 'format' | 'enum' | 'default';
/** Колонки свойств схемы (этап 5). */
export type SchemaColumnId = 'required' | 'format' | 'enum' | 'default';

/** Структурные действия над активной строкой — для кнопок панели. */
export interface TreeTableHandle {
  /** Добавить поле или элемент: в активный контейнер либо рядом с активным узлом. */
  add: () => void;
  remove: () => void;
  moveUp: () => void;
  moveDown: () => void;
}

export interface TreeTableProps {
  editor: EditorModel;
  /** Отображаемые колонки. */
  columns?: readonly ColumnId[];
  /** Высота прокручиваемой области. */
  maxHeight?: number | string;
  emptyText?: string;
  className?: string;
  ariaLabel?: string;
  /** Только просмотр: правки, добавление, удаление и перемещение недоступны. */
  readOnly?: boolean;
  /** Вопрос пользователю перед потерей данных; по умолчанию window.confirm. */
  confirm?: (message: string) => boolean;
  /** Правка не выполнена: текст ошибки. */
  onError?: (message: string) => void;
  /** Сменилась активная строка (null — ничего не активно). */
  onActiveChange?: (nodeId: string | null) => void;
  /**
   * Пользователь начал правку ячейки: Enter, F2, двойной щелчок или ввод символа (третий аргумент).
   * Без обработчика правка открывается встроенным редактором ячейки.
   */
  onEditStart?: (nodeId: string, column: ColumnId, typedChar?: string) => void;
}

interface ActiveCell {
  rowId: string;
  column: ColumnId;
}

type Editing = ActiveCell & { typedChar?: string };

const ROW_HEIGHT = 30;
/** Высота строки в компактном режиме плотности. */
const COMPACT_ROW_HEIGHT = 26;
/** Ширина пустой колонки под стрелку раскрытия (слева от колонок данных). */
const EXPAND_COLUMN_WIDTH = 30;
const DEFAULT_COLUMNS: readonly ColumnId[] = ['key', 'type', 'value'];
const SCHEMA_COLUMNS: readonly SchemaColumnId[] = ['required', 'format', 'enum', 'default'];
/** Колонки, которые можно выделить клавишей Tab. */
const FOCUSABLE: readonly ColumnId[] = ['key', 'type', 'value', 'required', 'format', 'enum', 'default'];
/** Колонки, ширину которых пользователь может менять перетаскиванием границы. */
const RESIZABLE_COLUMNS: readonly ColumnId[] = ['key', 'type', 'value', 'required', 'format', 'enum', 'default'];
/** Нижняя граница ширины колонки при ресайзе. */
const MIN_COLUMN_WIDTH: Record<ColumnId, number> = {
  key: 160,
  type: 80,
  value: 180,
  actions: 60,
  required: 80,
  format: 80,
  enum: 80,
  default: 80,
};
/** Ширина трека по умолчанию (для minmax — нижняя граница, для фиксированных — сама ширина). */
const DEFAULT_MIN_TRACK: Record<ColumnId, number> = {
  key: 200,
  type: 172,
  value: 180,
  actions: 128,
  required: 80,
  format: 110,
  enum: 140,
  default: 140,
};
const WIDTHS_STORAGE_KEY = 'mdy-json-editor.column-widths';
const DENSITY_STORAGE_KEY = 'mdy-json-editor.density';

const COLUMN_WIDTH: Record<ColumnId, string> = {
  // Key ограничена по ширине, чтобы Type стоял ближе к ключам; Type — фиксированная
  // колонка, бейджи в ней выровнены по левому краю независимо от отступа вложенности.
  key: 'minmax(200px, 320px)',
  type: '172px',
  value: 'minmax(180px, 2fr)',
  actions: '128px',
  required: '80px',
  format: '110px',
  enum: 'minmax(140px, 1fr)',
  default: 'minmax(140px, 1fr)',
};

type ColumnWidths = Partial<Record<ColumnId, number>>;

function storageOrNull(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Проверяет и нормализует ширины колонок из хранилища (localStorage или настроек Electron). */
function normalizeColumnWidths(parsed: unknown): ColumnWidths {
  if (!parsed || typeof parsed !== 'object') return {};
  const out: ColumnWidths = {};
  for (const column of RESIZABLE_COLUMNS) {
    const value = (parsed as Record<string, unknown>)[column];
    if (typeof value === 'number' && Number.isFinite(value)) {
      out[column] = Math.round(Math.max(MIN_COLUMN_WIDTH[column], value));
    }
  }
  return out;
}

/** Сохранённые ширины колонок; битые или чужие значения игнорируются. */
function readStoredColumnWidths(): ColumnWidths {
  const storage = storageOrNull();
  if (!storage) return {};
  try {
    return normalizeColumnWidths(JSON.parse(storage.getItem(WIDTHS_STORAGE_KEY) ?? '{}'));
  } catch {
    return {};
  }
}

function storeColumnWidths(widths: ColumnWidths): void {
  const storage = storageOrNull();
  if (!storage) return;
  try {
    storage.setItem(WIDTHS_STORAGE_KEY, JSON.stringify(widths));
  } catch {
    // Хранилище недоступно (приватный режим, запрет) — ширины остаются только в состоянии.
  }
}

type Density = 'comfortable' | 'compact';

/** Допустимое значение плотности; всё остальное — null. */
function normalizeDensity(value: unknown): Density | null {
  return value === 'compact' || value === 'comfortable' ? value : null;
}

/** Режим плотности строк: по умолчанию обычный (30px), компактный включается вручную. */
function readStoredDensity(): Density {
  const storage = storageOrNull();
  if (!storage) return 'comfortable';
  try {
    return normalizeDensity(storage.getItem(DENSITY_STORAGE_KEY)) ?? 'comfortable';
  } catch {
    return 'comfortable';
  }
}

function storeDensity(density: Density): void {
  const storage = storageOrNull();
  if (!storage) return;
  try {
    storage.setItem(DENSITY_STORAGE_KEY, density);
  } catch {
    // Хранилище недоступно — режим остаётся только в состоянии.
  }
}

/**
 * Настройки Electron (preload): асинхронное чтение/запись без localStorage.
 * Первое синхронное обращение к localStorage в окне Electron задерживает первую отрисовку
 * на несколько секунд, поэтому в настольном приложении ширины и плотность хранятся здесь.
 */
interface ElectronSettingsApi {
  readSettings: () => Promise<{ density?: unknown; columnWidths?: unknown }>;
  writeSettings: (settings: { density?: Density; columnWidths?: ColumnWidths }) => Promise<unknown>;
}

function electronSettingsApi(): ElectronSettingsApi | null {
  const api =
    typeof window !== 'undefined'
      ? (window as unknown as { electronAPI?: Partial<ElectronSettingsApi> }).electronAPI
      : undefined;
  return api && typeof api.readSettings === 'function' && typeof api.writeSettings === 'function'
    ? (api as ElectronSettingsApi)
    : null;
}

/** Подсказка ключа: полный ключ/индекс и комментарий узла, если он есть. */
function keyTitle(node: DocNode): string {
  const key = displayKey(node);
  const comment = node.meta.commentBefore || node.meta.comment;
  return comment ? `${key}\n${comment}` : key;
}

/**
 * Видимость направляющих верхних уровней для строки: линия уровня L (0 … depth-2)
 * продолжается, только пока у ребёнка предка на этом уровне есть более поздние соседи.
 * Под последним ребёнком (уголок └) линия уровня обрывается и его потомкам не рисуется.
 */
function ancestorGuideLevels(node: DocNode): boolean[] {
  const levels: boolean[] = [];
  if (node.depth < 2) return levels;
  const chain: DocNode[] = [];
  for (let current: DocNode | null = node; current; current = current.parent) chain.unshift(current);
  // chain[0] — корень (depth 0); chain[level + 1] — ребёнок предка уровня level.
  for (let level = 0; level <= node.depth - 2; level++) {
    const child = chain[level + 1];
    const parent = child?.parent;
    levels.push(Boolean(parent && parent.children[parent.children.length - 1] !== child));
  }
  return levels;
}

export const isSchemaColumn = (column: ColumnId): column is SchemaColumnId =>
  column === 'required' || column === 'format' || column === 'enum' || column === 'default';

/** Иконка типа перед ключом: {} object, [] array, # integer/number, T string, ⊤ boolean, ∅ null. */
export function typeIcon(node: DocNode): string {
  switch (node.valueType) {
    case 'object':
      return '{}';
    case 'array':
      return '[]';
    case 'integer':
    case 'number':
      return '#';
    case 'boolean':
      return '⊤';
    case 'null':
      return '∅';
    default:
      return 'T';
  }
}

/** Текст ячейки свойства схемы. */
function schemaCellText(column: SchemaColumnId, info: SchemaPropertyInfo): string {
  if (column === 'required') return info.required ? 'yes' : '';
  if (column === 'format') return info.format ?? '';
  if (column === 'enum') return info.enumItems.map(scalarToken).join(', ');
  return info.hasDefault ? scalarToken(info.default) : '';
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');
const browserConfirm = (message: string): boolean => typeof window !== 'undefined' && window.confirm(message);


/** Можно ли править узел в модели (не корень, не только чтение, документ без ошибок). */
const canEditNode = (editor: EditorModel, node: DocNode): boolean => Boolean(node.parent) && !node.readonly && editor.valid;

/**
 * Дерево-таблица: видимые строки модели с виртуализацией прокрутки.
 * Состояние документа хранится в модели; таблица держит только активную ячейку и открытый редактор.
 */
export const TreeTable = forwardRef<TreeTableHandle, TreeTableProps>(function TreeTable(
  {
    editor,
    columns: columnsProp,
    maxHeight = 360,
    emptyText,
    className,
    ariaLabel,
    readOnly = false,
    confirm = browserConfirm,
    onError,
    onActiveChange,
    onEditStart,
  },
  ref,
) {
  const { rows } = useEditor(editor);
  const { t, e } = useT();
  const editBlockReason = (node: DocNode): string => (node.parent ? t('tree.nodeReadOnly') : t('tree.rootCannotEdit'));
  // Колонки Format/Enum/Default появляются, когда среди видимых строк есть свойства схемы;
  // явно переданные columns учитываются как есть.
  const columns = useMemo<readonly ColumnId[]>(() => {
    const base = columnsProp ?? DEFAULT_COLUMNS;
    if (columnsProp !== undefined) return base;
    const hasSchema = rows.some(row => editor.getPropertyInfo(row.id) !== null);
    return hasSchema ? [...base, ...SCHEMA_COLUMNS] : base;
  }, [columnsProp, rows, editor]);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState<ActiveCell | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const editable = !readOnly && editor.valid;

  // ─── Массив объектов в виде таблицы ────────────────────────────────────────
  // Режим запоминается по пути узла и переживает пересборку строк.
  const [tableMode, setTableMode] = useState<ReadonlySet<string>>(() => new Set());
  const [tableLimit, setTableLimit] = useState<Map<string, number>>(() => new Map());
  /** Развёрнутые вложенные значения в ячейках таблицы массива (по id узла). */
  const [nestedOpen, setNestedOpen] = useState<ReadonlySet<string>>(() => new Set());
  const [activeField, setActiveField] = useState<string | null>(null);
  const [columnWidths, setColumnWidths] = useState<ColumnWidths>({});
  const resizeCleanupRef = useRef<(() => void) | null>(null);
  const [density, setDensity] = useState<Density>('comfortable');
  const [storageReady, setStorageReady] = useState(false);
  // Последние сохранённые значения: настройки пишутся только при реальном изменении.
  const savedWidthsRef = useRef('{}');
  const savedDensityRef = useRef<Density>('comfortable');
  const [menu, setMenu] = useState<{ x: number; y: number; nodeId: string } | null>(null);
  const compact = density === 'compact';
  const rowHeight = compact ? COMPACT_ROW_HEIGHT : ROW_HEIGHT;
  const rowHeightRef = useRef(rowHeight);
  rowHeightRef.current = rowHeight;
  const controllers = useRef(new Map<string, ArrayTableHandle>());
  const [heights, setHeights] = useState<Map<string, number>>(() => new Map());
  const observer = useRef<ResizeObserver | null>(null);

  const isTable = useCallback(
    (node: DocNode): boolean => node.kind === 'array' && tableMode.has(node.pathKey),
    [tableMode],
  );

  // Таблица массива показывается блоком под узлом; сами элементы из списка строк исключены.
  const viewRows = useMemo(() => {
    const out: DocNode[] = [];
    let skipDepth = -1;
    for (const node of rows) {
      if (skipDepth >= 0) {
        if (node.depth > skipDepth) continue;
        skipDepth = -1;
      }
      out.push(node);
      if (isTable(node)) skipDepth = node.depth;
    }
    return out;
  }, [rows, isTable]);

  // ─── Поиск и фильтры ───────────────────────────────────────────────────────
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [searchIndex, setSearchIndex] = useState(0);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState<ReadonlySet<string>>(() => new Set());
  const [maxDepth, setMaxDepth] = useState<number | null>(null);
  const [pathPrefix, setPathPrefix] = useState('');
  const [expandLevel, setExpandLevel] = useState('');
  const searchRef = useRef<HTMLInputElement | null>(null);

  // Поиск дебаунсится (150 мс), чтобы не пересчитывать на каждом символе.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 150);
    return () => clearTimeout(timer);
  }, [query]);

  // Все узлы документа (включая свёрнутые): поиск должен находить и их.
  const allNodes = useMemo(() => {
    const out: DocNode[] = [];
    const root = editor.getRows()[0];
    const walk = (node: DocNode) => {
      out.push(node);
      node.children.forEach(walk);
    };
    if (root) walk(root);
    return out;
  }, [editor, rows]);

  /** Максимальная абсолютная глубина узлов поддерева — для бейджа depth: N у контейнеров. */
  const subtreeMaxDepth = useMemo(() => {
    const out = new Map<string, number>();
    // allNodes — обход в прямом порядке (родитель раньше детей), поэтому с конца дети уже посчитаны.
    for (let i = allNodes.length - 1; i >= 0; i--) {
      const node = allNodes[i];
      let max = node.depth;
      for (const child of node.children) {
        const depth = out.get(child.id);
        if (depth !== undefined && depth > max) max = depth;
      }
      out.set(node.id, max);
    }
    return out;
  }, [allNodes]);

  // Совпадения по ключу, значению и пути.
  const matches = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    if (!q) return [];
    return allNodes.filter(node => {
      const key = displayKey(node).toLowerCase();
      const path = formatPath(node.getPath()).toLowerCase();
      const value = node.kind === 'value' ? displayValue(node.value).toLowerCase() : '';
      return key.includes(q) || value.includes(q) || path.includes(q);
    });
  }, [allNodes, debouncedQuery]);

  const matchIds = useMemo(() => new Set(matches.map(m => m.id)), [matches]);
  const currentMatch = matches[Math.min(searchIndex, Math.max(0, matches.length - 1))] ?? null;

  /** Авторазворот предков и переход к совпадению. */
  const goToMatch = useCallback(
    (index: number) => {
      if (matches.length === 0) return;
      const next = ((index % matches.length) + matches.length) % matches.length;
      const node = matches[next];
      setSearchIndex(next);
      let parent = node.parent;
      while (parent) {
        editor.expand(parent.id);
        parent = parent.parent;
      }
      setActive({ rowId: node.id, column: 'key' });
      setActiveField(null);
      // Активная строка прокручивается в поле зрения эффектом по activeIndex.
    },
    [matches, editor],
  );

  const toggleType = (type: string) => {
    setTypeFilter(prev => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  };

  const hasFilters = typeFilter.size > 0 || maxDepth !== null || pathPrefix.trim() !== '';
  const typeBucket = (node: DocNode): string => (node.valueType === 'integer' ? 'number' : node.valueType);
  const passesFilters = (node: DocNode): boolean => {
    if (typeFilter.size > 0 && !typeFilter.has(typeBucket(node))) return false;
    if (maxDepth !== null && node.depth > maxDepth) return false;
    const prefix = pathPrefix.trim().toLowerCase();
    if (prefix) {
      const path = formatPath(node.getPath()).toLowerCase().replace(/^\$\.?/, '');
      if (!path.startsWith(prefix.replace(/^\$\.?/, ''))) return false;
    }
    return true;
  };

  // Отфильтрованные строки: предки сохраняются для контекста.
  const displayRows = useMemo(() => {
    if (!hasFilters) return viewRows;
    const keep = new Set<string>();
    for (const node of viewRows) {
      if (!passesFilters(node)) continue;
      keep.add(node.id);
      let parent = node.parent;
      while (parent) {
        keep.add(parent.id);
        parent = parent.parent;
      }
    }
    return viewRows.filter(node => keep.has(node.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewRows, hasFilters, typeFilter, maxDepth, pathPrefix]);

  /**
   * Зебра по родителю: дети одного родителя получают один фон, а группы разных
   * родителей чередуются в порядке первого появления детей в списке строк.
   */
  const zebraGroups = useMemo(() => {
    const groups = new Map<string, number>();
    let next = 0;
    for (const node of displayRows) {
      if (!node.parent || groups.has(node.parent.id)) continue;
      groups.set(node.parent.id, next++);
    }
    return groups;
  }, [displayRows]);

  const resetFilters = () => {
    setTypeFilter(new Set());
    setMaxDepth(null);
    setPathPrefix('');
  };

  /** Развернуть всё до уровня N и свернуть остальное. */
  const expandToLevel = (level: number) => {
    if (!Number.isFinite(level)) return;
    for (const node of allNodes) {
      if (node.children.length === 0) continue;
      if (node.depth < level) editor.expand(node.id);
      else editor.collapse(node.id);
    }
  };

  /** Подсветка найденной подстроки в тексте ячейки. */
  const highlight = (text: string) => {
    const q = debouncedQuery.trim();
    if (!q) return text;
    const lower = text.toLowerCase();
    const i = lower.indexOf(q.toLowerCase());
    if (i < 0) return text;
    return (
      <>
        {text.slice(0, i)}
        <mark className="jte-search-mark">{text.slice(i, i + q.length)}</mark>
        {text.slice(i + q.length)}
      </>
    );
  };

  // Высота блока строки измеряется: блок с таблицей массива выше одной строки.
  // Обычные строки имеют высоту rowHeight и в карте не хранятся — иначе при прокрутке
  // карта росла бы на тысячи записей, а каждая новая строка копировала бы её целиком.
  const observeBlock = useCallback((el: HTMLDivElement | null) => {
    if (!el) return undefined;
    if (!observer.current) {
      observer.current = new ResizeObserver(entries => {
        setHeights(prev => {
          let next: Map<string, number> | null = null;
          for (const entry of entries) {
            const id = (entry.target as HTMLElement).dataset.rowId;
            const box = entry.borderBoxSize?.[0];
            const h = box ? box.blockSize : (entry.target as HTMLElement).getBoundingClientRect().height;
            if (!id || h <= 0) continue;
            const baseRow = Math.abs(h - rowHeightRef.current) < 0.5;
            const current = (next ?? prev).get(id);
            if (baseRow) {
              if (current !== undefined) {
                if (!next) next = new Map(prev);
                next.delete(id);
              }
            } else if (current === undefined || Math.abs(current - h) > 0.5) {
              if (!next) next = new Map(prev);
              next.set(id, h);
            }
          }
          return next ?? prev;
        });
      });
    }
    observer.current.observe(el);
    // React 19: при размонтировании блока снимаем наблюдение, чтобы не копить отсоединённые узлы.
    return () => observer.current?.unobserve(el);
  }, []);
  useEffect(() => () => observer.current?.disconnect(), []);

  // В Electron ширины и плотность читаются асинхронно через preload: синхронное обращение
  // к localStorage при первой отрисовке задерживает появление таблицы на несколько секунд.
  // В вебе (без electronAPI) используется localStorage.
  useEffect(() => {
    const api = electronSettingsApi();
    if (api) {
      let cancelled = false;
      void api
        .readSettings()
        .then(settings => {
          if (cancelled) return;
          const storedWidths = normalizeColumnWidths(settings?.columnWidths);
          savedWidthsRef.current = JSON.stringify(storedWidths);
          const storedDensity = normalizeDensity(settings?.density);
          savedDensityRef.current = storedDensity ?? 'comfortable';
          if (Object.keys(storedWidths).length > 0) setColumnWidths(storedWidths);
          if (storedDensity) setDensity(storedDensity);
          setStorageReady(true);
        })
        .catch(() => {
          if (!cancelled) setStorageReady(true);
        });
      return () => {
        cancelled = true;
      };
    }
    const storedWidths = readStoredColumnWidths();
    savedWidthsRef.current = JSON.stringify(storedWidths);
    if (Object.keys(storedWidths).length > 0) setColumnWidths(storedWidths);
    const storedDensity = readStoredDensity();
    savedDensityRef.current = storedDensity;
    if (storedDensity !== 'comfortable') setDensity(storedDensity);
    setStorageReady(true);
    return undefined;
  }, []);
  // Ширины колонок и плотность запоминаются между сессиями (Electron — настройки, веб — localStorage).
  useEffect(() => {
    if (!storageReady) return;
    const serialized = JSON.stringify(columnWidths);
    if (serialized === savedWidthsRef.current) return;
    savedWidthsRef.current = serialized;
    const api = electronSettingsApi();
    if (api) void api.writeSettings({ columnWidths }).catch(() => undefined);
    else storeColumnWidths(columnWidths);
  }, [columnWidths, storageReady]);
  useEffect(() => {
    if (!storageReady) return;
    if (density === savedDensityRef.current) return;
    savedDensityRef.current = density;
    const api = electronSettingsApi();
    if (api) void api.writeSettings({ density }).catch(() => undefined);
    else storeDensity(density);
  }, [density, storageReady]);
  // Контекстное меню закрывается по Escape и по клику вне меню.
  useEffect(() => {
    if (!menu) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target as HTMLElement).closest('.jte-context-menu')) setMenu(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenu(null);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menu]);
  useEffect(() => () => resizeCleanupRef.current?.(), []);

  const activeRef = useRef<ActiveCell | null>(null);
  activeRef.current = active;

  const virtualizer = useVirtualizer({
    count: displayRows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: index => heights.get(displayRows[index]?.id) ?? rowHeight,
    // Небольшой запас строк за пределами окна: меньше строк перерисовывается при прокрутке.
    overscan: 6,
  });
  useEffect(() => {
    virtualizer.measure();
  }, [heights, rowHeight, virtualizer]);
  // Смена плотности сбрасывает измеренные высоты: строки снова оцениваются по rowHeight.
  useEffect(() => {
    setHeights(new Map());
  }, [density]);

  const columnTrack = useCallback(
    (column: ColumnId) => {
      const px = columnWidths[column];
      return px === undefined ? COLUMN_WIDTH[column] : `${px}px`;
    },
    [columnWidths],
  );
  const gridTemplate = useMemo(
    () => `${EXPAND_COLUMN_WIDTH}px ${columns.map(columnTrack).join(' ')}`,
    [columns, columnTrack],
  );

  /** Предел ширины колонки: остальные колонки не должны сжиматься ниже своих минимумов. */
  const maxColumnWidth = useCallback(
    (column: ColumnId): number => {
      const tableWidth = scrollRef.current?.clientWidth ?? 0;
      if (tableWidth <= 0) return Number.POSITIVE_INFINITY;
      let others = 0;
      for (const c of columns) if (c !== column) others += columnWidths[c] ?? DEFAULT_MIN_TRACK[c];
      return Math.max(MIN_COLUMN_WIDTH[column], tableWidth - EXPAND_COLUMN_WIDTH - others);
    },
    [columns, columnWidths],
  );

  /** Перетаскивание границы колонки: ширина считается от исходной и ограничивается min/max. */
  const startResize = (event: React.PointerEvent<HTMLElement>, column: ColumnId) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const headerCell = event.currentTarget.closest('[role="columnheader"]') as HTMLElement | null;
    const measured = headerCell?.getBoundingClientRect().width ?? 0;
    const startWidth = columnWidths[column] ?? (measured > 0 ? measured : DEFAULT_MIN_TRACK[column]);
    const startX = event.clientX;
    const min = MIN_COLUMN_WIDTH[column];
    const max = maxColumnWidth(column);
    const onMove = (moveEvent: PointerEvent) => {
      const next = Math.round(Math.min(max, Math.max(min, startWidth + (moveEvent.clientX - startX))));
      setColumnWidths(prev => (prev[column] === next ? prev : { ...prev, [column]: next }));
    };
    const onEnd = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      resizeCleanupRef.current = null;
    };
    resizeCleanupRef.current?.();
    resizeCleanupRef.current = onEnd;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
  };

  /** Клавиатурный ресайз: стрелки меняют ширину колонки с шагом 8px. */
  const onResizeKeyDown = (event: React.KeyboardEvent<HTMLElement>, column: ColumnId) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    event.stopPropagation();
    const headerCell = event.currentTarget.closest('[role="columnheader"]') as HTMLElement | null;
    const measured = headerCell?.getBoundingClientRect().width ?? 0;
    const current = columnWidths[column] ?? (measured > 0 ? measured : DEFAULT_MIN_TRACK[column]);
    const delta = event.key === 'ArrowRight' ? 8 : -8;
    const next = Math.round(Math.min(maxColumnWidth(column), Math.max(MIN_COLUMN_WIDTH[column], current + delta)));
    setColumnWidths(prev => (prev[column] === next ? prev : { ...prev, [column]: next }));
  };

  const resetColumnWidth = (column: ColumnId) => {
    setColumnWidths(prev => {
      if (prev[column] === undefined) return prev;
      const next = { ...prev };
      delete next[column];
      return next;
    });
  };
  const focusable = useMemo(() => FOCUSABLE.filter(c => columns.includes(c)), [columns]);

  const indexOf = useCallback((rowId: string) => displayRows.findIndex(r => r.id === rowId), [displayRows]);
  const activeIndex = active ? indexOf(active.rowId) : -1;

  // Предки выбранного узла: подсвечиваются, чтобы путь в дереве читался.
  const activeAncestors = useMemo(() => {
    const ids = new Set<string>();
    if (!active) return ids;
    const node = editor.getNode(active.rowId);
    let parent = node?.parent ?? null;
    while (parent) {
      ids.add(parent.id);
      parent = parent.parent;
    }
    return ids;
    // version — чтобы пересчитать пути после правок документа.
  }, [active, editor, editor.version]);

  // Активная строка исчезла из документа — выделение сбрасывается, открытый редактор закрывается.
  // Если узел не удалён, а скрыт (свернули предка или отфильтровали), выделение переходит
  // на ближайшего видимого предка — обычно на свёрнутый контейнер: его заголовок и путь остаются.
  // Строка таблицы массива в общий список строк не входит и считается существующей.
  useEffect(() => {
    if (!active) return;
    const node = editor.getNode(active.rowId);
    if (!node) {
      setActive(null);
    } else {
      const inArrayTable = Boolean(node.parent && isTable(node.parent));
      if (activeIndex < 0 && !inArrayTable) {
        const visible = new Set(displayRows.map(row => row.id));
        let parent = node.parent;
        while (parent && !visible.has(parent.id)) parent = parent.parent;
        const target = parent ?? displayRows[0];
        if (target) {
          setActive({
            rowId: target.id,
            column: columns.includes(active.column) ? active.column : focusable[0],
          });
        } else {
          setActive(null);
        }
      } else if (!columns.includes(active.column)) {
        setActive(null);
      }
    }
    if (editing) {
      const editNode = editor.getNode(editing.rowId);
      const editInTable = Boolean(editNode?.parent && isTable(editNode.parent));
      if (!editNode || (!editInTable && !displayRows.some(row => row.id === editing.rowId))) setEditing(null);
    }
  }, [active, activeIndex, columns, displayRows, editing, editor, focusable, isTable]);

  // Активная строка держится в поле зрения.
  useEffect(() => {
    if (activeIndex >= 0) virtualizer.scrollToIndex(activeIndex, { align: 'auto' });
  }, [activeIndex, virtualizer]);

  const move = useCallback((rowId: string, column: ColumnId) => {
    setActive({ rowId, column });
    setActiveField(null);
  }, []);

  /** Выделить элемент таблицы массива; field — активное поле (null — колонка «#»). */
  const moveTableCell = (itemId: string, field: string | null) => {
    setActive({ rowId: itemId, column: 'value' });
    setActiveField(field);
  };

  const setArrayMode = (node: DocNode, table: boolean) => {
    setTableMode(prev => {
      const next = new Set(prev);
      if (table) next.add(node.pathKey);
      else next.delete(node.pathKey);
      return next;
    });
  };

  const toggleNested = useCallback((id: string) => {
    setNestedOpen(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const activeChangeRef = useRef(onActiveChange);
  activeChangeRef.current = onActiveChange;
  useEffect(() => {
    activeChangeRef.current?.(active?.rowId ?? null);
  }, [active]);

  // ─── Правки ────────────────────────────────────────────────────────────────

  const report = useCallback((message: string) => onError?.(message), [onError]);

  const startEdit = (node: DocNode, column: ColumnId, typedChar?: string) => {
    if (readOnly || editing) return;
    if (onEditStart) {
      onEditStart(node.id, column, typedChar);
      return;
    }
    if (isSchemaColumn(column)) {
      const info = editor.getPropertyInfo(node.id);
      if (!info) {
        report(t('err.notSchemaProperty'));
        return;
      }
      if (column === 'default' && info.defaultType === null) {
        report(t('err.defaultScalarPropertiesOnly'));
        return;
      }
      if (!canEditNode(editor, node)) {
        report(editBlockReason(node));
        return;
      }
      setEditing({ rowId: node.id, column, typedChar });
      return;
    }
    if (column === 'value' && node.kind !== 'value') {
      // Контейнер в колонке значения разворачивается и сворачивается.
      editor.toggle(node.id);
      return;
    }
    if (!canEditNode(editor, node)) {
      report(editBlockReason(node));
      return;
    }
    if (column === 'key' && node.key === null) {
      report(t('err.arrayItemsNoKey'));
      return;
    }
    if (column === 'value' && node.valueType === 'null') {
      report(t('tree.nullEdit'));
      return;
    }
    setEditing({ rowId: node.id, column, typedChar });
  };

  /** После переименования выделение следует за узлом. */
  const moveKey = (id: string) => setActive({ rowId: id, column: 'key' });

  const activeNode = (): DocNode | undefined => (active ? rows.find(r => r.id === active.rowId) : undefined);

  /** Добавляет поле объекту или элемент массиву; для скаляра — рядом с ним. */
  const add = () => {
    const node = activeNode();
    if (!node || !editable) return;
    const target = node.kind === 'value' ? node.parent : node;
    if (!target) return;
    // Скаляр: новый элемент встаёт сразу после него; контейнер: ребёнком в конец.
    const isSibling = node.kind === 'value';
    const isMap = target.kind !== 'array';
    const key = isMap ? uniqueKey(target, 'field') : undefined;
    const next = isSibling ? target.children[(node.index ?? -1) + 1] : undefined;
    const result = editor.insertChild(
      target.id,
      { key, value: { kind: 'value', valueType: 'null', value: null } },
      next ? { beforeId: next.id } : {},
    );
    if (!result.ok) {
      report(e(result));
      return;
    }
    // Новое поле сразу получает имя: для него открывается редактор ключа.
    setActive({ rowId: result.value.id, column: isMap ? 'key' : 'value' });
    if (isMap) setEditing({ rowId: result.value.id, column: 'key' });
  };

  const remove = () => {
    const node = activeNode();
    if (!node || !editable) return;
    if (!canEditNode(editor, node)) return report(editBlockReason(node));
    if (node.children.length > 0 && !confirm(t('tree.deleteNested', { key: displayKey(node), count: node.children.length }))) return;
    // Выделение переходит к соседу на том же месте, иначе к родителю.
    const siblings = node.parent?.children ?? [];
    const neighbour = siblings[(node.index ?? 0) + 1]?.id ?? siblings[(node.index ?? 0) - 1]?.id ?? node.parent?.id;
    if (applyEdit(editor.remove(node.id), report) && neighbour) setActive({ rowId: neighbour, column: active?.column ?? 'key' });
  };

  const shift = (direction: 'up' | 'down') => {
    const node = activeNode();
    if (!node || !editable) return;
    if (!canEditNode(editor, node)) return report(editBlockReason(node));
    const result = editor.move(node.id, direction);
    if (result.ok) setActive({ rowId: result.value.id, column: active?.column ?? 'value' });
    else report(e(result));
  };

  useImperativeHandle(ref, () => ({ add, remove, moveUp: () => shift('up'), moveDown: () => shift('down') }));

  const onKeyDown = (event: React.KeyboardEvent) => {
    // Клавиатура открытого редактора обрабатывается им самим.
    if ((event.target as HTMLElement).closest('.jte-editor')) return;
    // Стрелки на ручке ресайза обрабатывает сама ручка; остальные клавиши идут браузеру.
    if ((event.target as HTMLElement).closest('.jte-col-resizer')) return;
    // Ctrl+F (Cmd+F) — фокус в поле поиска.
    if ((isMac ? event.metaKey : event.ctrlKey) && event.key.toLowerCase() === 'f') {
      event.preventDefault();
      searchRef.current?.focus();
      return;
    }
    // Строка таблицы массива не входит в общий список строк — берём её узел из модели.
    const tableItem = active ? (editor.getNode(active.rowId)?.parent?.id ?? '') : '';
    const inTable = Boolean(active && activeIndex < 0 && tableItem && isTable(editor.getNode(tableItem) as DocNode));
    if (!active || (activeIndex < 0 && !inTable)) {
      if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && displayRows.length > 0) {
        event.preventDefault();
        move(displayRows[0].id, focusable[0]);
      }
      return;
    }
    const node = inTable ? (editor.getNode(active.rowId) as DocNode) : displayRows[activeIndex];
    const colPos = focusable.indexOf(active.column);
    const mod = isMac ? event.metaKey : event.ctrlKey;
    const owner = node.parent && isTable(node.parent) ? node.parent : null;

    // Элемент таблицы массива: стрелки ходят по строкам его массива, Tab — по полям.
    if (owner) {
      const limit = tableLimit.get(owner.id) ?? 100;
      const controller = controllers.current.get(owner.id);
      // У массива скаляров ключей нет — единственная колонка значения.
      const fields = controller?.fields.length ? controller.fields : [VALUE_COLUMN];
      const index = node.index ?? 0;
      const isChar = event.key.length === 1 && !mod && !event.altKey && !event.metaKey;
      // Alt+стрелки — перемещение узла, оно обработано ниже общим кодом.
      if (!event.altKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        event.preventDefault();
        const down = event.key === 'ArrowDown';
        const sibling = owner.children[down ? index + 1 : index - 1];
        if (sibling && (!down || index + 1 < limit)) move(sibling.id, 'value');
        else if (down) {
          const after = displayRows[displayRows.findIndex(r => r.id === owner.id) + 1];
          if (after) move(after.id, focusable[0]);
        } else move(owner.id, 'value');
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        move(owner.id, 'value');
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        return;
      }
      if (event.key === 'Tab') {
        event.preventDefault();
        const back = event.shiftKey;
        const pos = fields.indexOf(activeField ?? '') + (back ? -1 : 1);
        if (pos >= 0 && pos < fields.length) setActiveField(fields[pos]);
        else {
          // За краем строки — крайнее поле у соседнего элемента.
          const sibling = owner.children[back ? index - 1 : index + 1];
          if (sibling && (back || index + 1 < limit)) moveTableCell(sibling.id, back ? fields[fields.length - 1] : fields[0]);
        }
        return;
      }
      if (event.key === 'Enter' || event.key === 'F2' || isChar) {
        event.preventDefault();
        controller?.startEdit(activeField ?? fields[0], 'value', isChar ? event.key : undefined);
        return;
      }
    }

    if (mod && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (readOnly) return;
      if (event.shiftKey) editor.redo();
      else editor.undo();
      return;
    }
    if (mod && event.key.toLowerCase() === 'y') {
      event.preventDefault();
      if (!readOnly) editor.redo();
      return;
    }
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      shift(event.key === 'ArrowUp' ? 'up' : 'down');
      return;
    }
    if (event.key === 'Delete' || event.key === 'Insert') {
      event.preventDefault();
      if (event.key === 'Delete') remove();
      else add();
      return;
    }

    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault();
        const next = displayRows[activeIndex + 1];
        if (next) move(next.id, active.column);
        return;
      }
      case 'ArrowUp': {
        event.preventDefault();
        const prev = displayRows[activeIndex - 1];
        if (prev) move(prev.id, active.column);
        return;
      }
      case 'ArrowLeft': {
        event.preventDefault();
        if (node.children.length > 0 && node.expanded) editor.collapse(node.id);
        else if (node.parent) move(node.parent.id, active.column);
        return;
      }
      case 'ArrowRight': {
        event.preventDefault();
        // Пустой массив-таблица: справа — сразу в пустое состояние, дальше идти некуда.
        if (node.children.length === 0) return;
        if (!node.expanded) {
          editor.expand(node.id);
          return;
        }
        // Развёрнутый массив-таблица: вниз — к его первой строке.
        const firstChild = isTable(node) ? node.children[0] : displayRows[activeIndex + 1];
        if (firstChild && firstChild.parent === node) {
          // В таблице фокус сразу на первой колонке значения, а не на индексе «#».
          move(firstChild.id, isTable(node) ? 'value' : active.column);
          if (isTable(node)) setActiveField(controllers.current.get(node.id)?.fields[0] ?? VALUE_COLUMN);
        }
        return;
      }
      case 'Home':
        event.preventDefault();
        if (displayRows[0]) move(displayRows[0].id, active.column);
        return;
      case 'End':
        event.preventDefault();
        if (displayRows.length > 0) move(displayRows[displayRows.length - 1].id, active.column);
        return;
      case 'Tab': {
        event.preventDefault();
        const delta = event.shiftKey ? -1 : 1;
        const nextPos = colPos + delta;
        if (nextPos >= 0 && nextPos < focusable.length) move(node.id, focusable[nextPos]);
        else if (event.shiftKey) {
          const prev = displayRows[activeIndex - 1];
          if (prev) move(prev.id, focusable[focusable.length - 1]);
        } else {
          const next = displayRows[activeIndex + 1];
          if (next) move(next.id, focusable[0]);
        }
        return;
      }
      case 'Enter':
      case 'F2':
        event.preventDefault();
        startEdit(node, active.column);
        return;
      default: {
        if (event.key.length === 1 && !mod && !event.altKey && !event.metaKey) {
          event.preventDefault();
          startEdit(node, active.column, event.key);
        }
      }
    }
  };

  const onToggleClick = (event: React.MouseEvent, node: DocNode) => {
    event.stopPropagation();
    if (event.shiftKey) editor.collapseDeep(node.id);
    else if (event.ctrlKey || event.metaKey) editor.expandDeep(node.id);
    else editor.toggle(node.id);
  };

  /** Кнопки List/Table: в колонке actions (если она включена явно) или overlay поверх строки. */
  const arrayModeSwitch = (node: DocNode, overlay: boolean) => (
    <span
      className={`jte-mode${overlay ? ' jte-mode-overlay' : ''}`}
      role="group"
      aria-label={t('tree.showAs')}
      title={node.kind === 'array' ? undefined : t('tree.onlyArrays')}
      onMouseDown={event => event.stopPropagation()}
    >
      {[false, true].map(table => (
        <button
          key={table ? 'table' : 'list'}
          type="button"
          className="jte-tool jte-mode-btn"
          aria-pressed={isTable(node) === table}
          disabled={node.kind !== 'array'}
          tabIndex={-1}
          onClick={() => setArrayMode(node, table)}
        >
          {table ? t('tree.table') : t('tree.list')}
        </button>
      ))}
    </span>
  );

  const renderCell = (node: DocNode, column: ColumnId) => {
    const isActive = active?.rowId === node.id && active.column === column;
    const classes = `jte-cell jte-cell-${column}${isActive ? ' jte-cell-active' : ''}`;
    const inEdit = editing?.rowId === node.id && editing.column === column;
    const inline = inEdit ? (
      <CellEditor
        editor={editor}
        node={node}
        column={column}
        schemaInfo={isSchemaColumn(column) ? editor.getPropertyInfo(node.id) : null}
        typedChar={editing?.typedChar}
        onCancel={() => setEditing(null)}
        onRenamed={moveKey}
        onError={report}
        confirm={confirm}
      />
    ) : null;
    const edit = () => startEdit(node, column);
    if (column === 'key') {
      // Последний ребёнок группы получает уголок └ — видно, где блок заканчивается.
      const siblings = node.parent?.children ?? [];
      const isLastChild = node.parent !== null && siblings[siblings.length - 1] === node;
      const hasChildren = node.children.length > 0;
      return (
        <div className={classes} data-column="key" onDoubleClick={edit}>
          {/* Линия вниз от стрелки раскрытого узла; продолжается у детей. */}
          {hasChildren && node.expanded && (
            <span
              className="jte-indent-stem"
              // 8px — padding-left ячейки, 8px — центр 16px-колонки стрелки.
              style={{ left: 8 + node.depth * 16 + 8 }}
              aria-hidden="true"
            />
          )}
          <span className="jte-leading">
            {node.depth > 0 && (
              // guides и branch — один flex-блок без gap: все линии на сетке шагом 16px.
              <span className="jte-indent-wrap" style={{ width: node.depth * 16 }} aria-hidden="true">
                {node.depth > 1 && (
                  <span className="jte-indent-guides" style={{ width: (node.depth - 1) * 16 }} aria-hidden="true">
                    {ancestorGuideLevels(node).map((visible, level) =>
                      visible ? (
                        <span
                          key={level}
                          className="jte-indent-guide-line"
                          style={{ left: 8 + level * 16 }}
                        />
                      ) : null,
                    )}
                  </span>
                )}
                <span
                  className={`jte-indent-branch${isLastChild ? ' jte-indent-branch-last' : ''}`}
                  aria-hidden="true"
                />
              </span>
            )}
            {hasChildren ? (
              // Стрелка — в своей 16px-колонке; её центр совпадает с линией уровня.
              <button
                type="button"
                className="jte-toggle jte-toggle-inline"
                aria-label={node.expanded ? t('tree.collapseNested') : t('tree.expandNested')}
                aria-expanded={node.expanded}
                tabIndex={-1}
                onMouseDown={event => event.stopPropagation()}
                onClick={event => onToggleClick(event, node)}
              >
                {node.expanded ? '▾' : '▸'}
              </button>
            ) : (
              // У листьев та же колонка пустая — иконки и ключи соседей выровнены.
              <span className="jte-toggle-inline jte-toggle-spacer" aria-hidden="true" />
            )}
          </span>
          <span className={`jte-type-icon jte-type-icon-${node.valueType}`} aria-hidden="true">
            {typeIcon(node)}
          </span>
          {inline ?? (
            <>
              <span
                className={`jte-key-text${node.key === null && node.index !== null ? ' jte-key-index' : ''}`}
                title={keyTitle(node)}
              >
                {highlight(displayKey(node))}
              </span>
              {node.meta.alias && <span className="jte-badge" title={t('tree.aliasOf', { alias: node.meta.alias })}>alias</span>}
              {node.meta.anchor && (
                <span className="jte-badge" title={t('tree.anchor', { anchor: node.meta.anchor })}>
                  &
                </span>
              )}
              {node.readonly && !node.meta.alias && <span className="jte-badge" title={t('tree.readOnly')}>ro</span>}
            </>
          )}
        </div>
      );
    }
    if (column === 'type') {
      return (
        <div className={classes} data-column="type" onDoubleClick={edit}>
          {inline ?? (
            <>
              <span className={`jte-type jte-type-${node.valueType}`}>{displayType(node)}</span>
              {node.kind !== 'value' && (
                <span className="jte-depth-badge" title={t('tree.maxDepth')}>
                  {t('tree.depthSuffix', { depth: subtreeMaxDepth.get(node.id) ?? node.depth })}
                </span>
              )}
            </>
          )}
        </div>
      );
    }
    if (isSchemaColumn(column)) {
      const info = editor.getPropertyInfo(node.id);
      // Required — флажок: клик сразу меняет required[] родительской схемы (§7.4).
      if (column === 'required') {
        const editable = Boolean(info) && !readOnly && editor.valid && canEditNode(editor, node);
        return (
          <div className={classes} data-column="required">
            {info ? (
              <input
                type="checkbox"
                className="jte-required-check"
                aria-label={t('cell.requiredFor', { key: node.key ?? '' })}
                checked={info.required}
                disabled={!editable}
                tabIndex={-1}
                onMouseDown={event => event.stopPropagation()}
                onChange={event => {
                  const result = editor.setRequired(node.id, event.target.checked);
                  if (!result.ok) report(e(result));
                }}
              />
            ) : null}
          </div>
        );
      }
      const text = info ? schemaCellText(column, info) : '';
      return (
        <div className={classes} data-column={column} onDoubleClick={info ? edit : undefined}>
          {inline ?? <span className="jte-value jte-schema-value">{text}</span>}
        </div>
      );
    }
    // Свёрнутый контейнер показывает стрелку: видно, что узел можно раскрыть.
    const text = node.kind === 'value' ? displayValue(node.value) : node.expanded ? '' : collapsedPreviewOf(node);
    if (column === 'actions') {
      // Колонка actions остаётся только при явном columns={[..., 'actions']}.
      return (
        <div className={classes} data-column="actions">
          {node.kind === 'array' && arrayModeSwitch(node, false)}
        </div>
      );
    }
    return (
      <div className={classes} data-column="value" onDoubleClick={edit}>
        {inline ?? (
          node.kind !== 'value' && !node.expanded ? (
            // Свёрнутый контейнер: превью — кнопка раскрытия, стрелка видна как признак.
            <button
              type="button"
              className="jte-value jte-value-preview jte-preview-btn"
              tabIndex={-1}
              aria-label={t('tree.expandLabel', { label: displayKey(node) })}
              title={t('tree.expandNested')}
              onMouseDown={event => event.stopPropagation()}
              onClick={event => {
                event.stopPropagation();
                editor.expand(node.id);
              }}
            >
              {highlight(text)}
            </button>
          ) : (
            <span
              className={`jte-value jte-value-${node.valueType}${
                node.kind !== 'value' ? ' jte-value-preview' : ''
              }${node.kind === 'value' && node.value === null ? ' jte-value-null' : ''}`}
              title={node.kind === 'value' ? text : undefined}
            >
              {highlight(text)}
            </span>
          )
        )}
      </div>
    );
  };

  /** Копирование в буфер: Clipboard API, при недоступности — запасной execCommand. */
  const copyText = async (text: string): Promise<void> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return;
      }
    } catch {
      // Clipboard API запрещён (например, file://) — пробуем запасной способ.
    }
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '0';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    try {
      if (typeof document.execCommand === 'function') document.execCommand('copy');
    } finally {
      area.remove();
    }
  };

  /** «Copy value»: скаляр — текстом, контейнер — исходным фрагментом документа (JSON/YAML). */
  const copyNode = (nodeId: string, kind: 'path' | 'value'): void => {
    const node = editor.getNode(nodeId);
    if (!node) return;
    const text =
      kind === 'path'
        ? formatPath(node.getPath())
        : node.kind === 'value'
          ? String(node.value)
          : editor.text.slice(node.range.valueStart, node.range.valueEnd);
    void copyText(text);
  };

  const body = (
    <div
      className="jte-scroll"
      ref={scrollRef}
      style={{ maxHeight, overflowY: 'auto' }}
      role="rowgroup"
    >
      <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
        {virtualizer.getVirtualItems().map(virtualRow => {
          const node = displayRows[virtualRow.index];
          const isActive = active?.rowId === node.id;
          const asTable = isTable(node);
          const zebra = node.parent !== null && ((zebraGroups.get(node.parent.id) ?? 0) % 2 === 1);
          // Активная строка — элемент этого массива-таблицы.
          const activeItem = asTable && active !== null && node.children.some(c => c.id === active.rowId);
          return (
            <div
              key={node.id}
              data-row-id={node.id}
              ref={observeBlock}
              className={`jte-block${asTable ? ' jte-block-table' : ''}`}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                transform: `translateY(${virtualRow.start}px)`,
              }}
            >
              <div
                role="row"
                aria-level={node.depth + 1}
                aria-selected={isActive}
                aria-expanded={node.children.length > 0 ? node.expanded : undefined}
                className={`jte-row${isActive ? ' jte-row-active' : ''}${
                  activeAncestors.has(node.id) ? ' jte-row-on-path' : ''
                }${matchIds.has(node.id) ? ' jte-row-match' : ''}${
                  currentMatch?.id === node.id ? ' jte-row-match-current' : ''
                }${zebra ? ' jte-row-zebra' : ''}${node.readonly ? ' jte-row-readonly' : ''}${
                  node.parent === null ? ' jte-row-root' : ''
                }${node.kind !== 'value' ? ' jte-row-container' : ''}${
                  node.parent !== null && node.parent.parent === null ? ' jte-row-top' : ''
                }${node.depth > 1 ? ' jte-row-nested' : ''}`}
                style={{
                  display: 'grid',
                  gridTemplateColumns: gridTemplate,
                  height: rowHeight,
                }}
              onMouseDown={event => {
                // Клик по ячейке переносит выделение; двойной щелчок начинает правку.
                if (event.button !== 0) return;
                const column = (event.target as HTMLElement).closest<HTMLElement>('[data-column]')?.dataset.column as
                  | ColumnId
                  | undefined;
                move(node.id, column && FOCUSABLE.includes(column) ? column : active?.rowId === node.id ? active.column : focusable[0]);
              }}
              onContextMenu={event => {
                event.preventDefault();
                event.stopPropagation();
                setMenu({ x: event.clientX, y: event.clientY, nodeId: node.id });
              }}
            >
              <div className="jte-cell jte-cell-expand" data-column="expand">
                {/* Стрелка раскрытия перенесена в колонку Key, к самому ключу. */}
              </div>
              {columns.map(column => (
                <div key={column} role="gridcell" className="jte-gridcell" style={{ display: 'contents' }}>
                  {renderCell(node, column)}
                </div>
              ))}
              {/* Переключатель List/Table — у развёрнутых массивов: на свёрнутой (▸)
                  строке он не нужен, вид таблицы всё равно показывает блок. */}
              {node.kind === 'array' && node.expanded && !columns.includes('actions') && arrayModeSwitch(node, true)}
              {/* Цветовая полоса глубины — у самого правого края окна. */}
              {node.depth > 0 && (
                <span className={`jte-depth-bar jte-depth-${node.depth % 6}`} aria-hidden="true" />
              )}
              {/* Горизонтальный разделитель начинается после отступа и колонки стрелки. */}
              <span className="jte-row-sep" style={{ left: 8 + node.depth * 16 + 16 }} aria-hidden="true" />
              </div>
              {asTable && node.expanded && (
                <ArrayTable
                  editor={editor}
                  owner={node}
                  limit={tableLimit.get(node.id) ?? 100}
                  activeId={activeItem ? active.rowId : null}
                  activeField={activeItem ? activeField : null}
                  readOnly={readOnly}
                  confirm={confirm}
                  onError={report}
                  onActivate={moveTableCell}
                  onLimitChange={limit => setTableLimit(prev => new Map(prev).set(node.id, limit))}
                  nestedExpanded={nestedOpen}
                  onNestedToggle={toggleNested}
                  onController={controller => {
                    if (controller) controllers.current.set(node.id, controller);
                    else controllers.current.delete(node.id);
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className={`jte-table${compact ? ' jte-compact' : ''}${className ? ` ${className}` : ''}`}>
      {/* Поиск по ключу, значению и пути; Ctrl+F ставит фокус сюда. */}
      <div className="jte-find-bar" role="search">
        <input
          ref={searchRef}
          type="search"
          className="jte-find-input"
          placeholder={t('tree.search')}
          aria-label={t('tree.searchDocument')}
          value={query}
          onChange={event => setQuery(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.preventDefault();
              goToMatch(event.shiftKey ? searchIndex - 1 : searchIndex + 1);
            }
            if (event.key === 'Escape') {
              event.preventDefault();
              setQuery('');
            }
          }}
        />
        {debouncedQuery.trim() !== '' && <span className="jte-find-count">{t('tree.found', { count: matches.length })}</span>}
        <button
          type="button"
          className="jte-tool"
          aria-label={t('tree.previousMatch')}
          disabled={matches.length === 0}
          onClick={() => goToMatch(searchIndex - 1)}
        >
          ↑
        </button>
        <button
          type="button"
          className="jte-tool"
          aria-label={t('tree.nextMatch')}
          disabled={matches.length === 0}
          onClick={() => goToMatch(searchIndex + 1)}
        >
          ↓
        </button>
        <button type="button" className="jte-tool" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(value => !value)}>
          {t('tree.filters')}
        </button>
        <button
          type="button"
          className="jte-tool"
          aria-pressed={compact}
          title={t('tree.compactHint')}
          onClick={() => setDensity(compact ? 'comfortable' : 'compact')}
        >
          {t('tree.compact')}
        </button>
      </div>
      {filtersOpen && (
        <div className="jte-filter-bar">
          <span className="jte-filter-group">
            {['object', 'array', 'string', 'number', 'boolean', 'null'].map(type => (
              <label key={type} className="jte-filter-option">
                <input type="checkbox" checked={typeFilter.has(type)} onChange={() => toggleType(type)} /> {type}
              </label>
            ))}
          </span>
          <label className="jte-filter-option">
            {t('tree.depth')}
            <input
              type="number"
              min={0}
              value={maxDepth ?? ''}
              aria-label={t('tree.maxDepthFilter')}
              onChange={event => setMaxDepth(event.target.value === '' ? null : Number(event.target.value))}
            />
          </label>
          <label className="jte-filter-option">
            {t('tree.pathPrefix')}
            <input type="text" value={pathPrefix} aria-label={t('tree.pathPrefix')} onChange={event => setPathPrefix(event.target.value)} />
          </label>
          <label className="jte-filter-option">
            {t('tree.expandTo')}
            <input
              type="number"
              min={0}
              value={expandLevel}
              aria-label={t('tree.expandToLevel')}
              onChange={event => {
                setExpandLevel(event.target.value);
                if (event.target.value !== '') expandToLevel(Number(event.target.value));
              }}
            />
          </label>
        </div>
      )}
      {hasFilters && (
        <div className="jte-filter-banner" role="status">
          {t('tree.showingOf', { shown: displayRows.length, total: viewRows.length })}
          <button type="button" className="jte-tool" onClick={resetFilters}>
            {t('tree.reset')}
          </button>
        </div>
      )}
      <div
        className="jte-tree"
        role="treegrid"
        aria-label={ariaLabel ?? t('tree.document')}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onFocus={event => {
          // Фокус на ручке ресайза не должен менять активную строку.
          if ((event.target as HTMLElement).closest('.jte-col-resizer')) return;
          // Фокус пришёл извне: выделяем первую строку, чтобы клавиатура работала сразу.
          if (!active && rows.length > 0 && !event.currentTarget.contains(event.relatedTarget as Node)) {
            move(displayRows[0].id, focusable[0]);
          }
        }}
      >
        <div className="jte-header" style={{ display: 'grid', gridTemplateColumns: gridTemplate }} role="row">
          <div className="jte-cell jte-cell-expand" />
          {columns.map(column => (
            <div key={column} role="columnheader" className={`jte-cell jte-cell-${column} jte-header-cell`}>
              {column}
              {RESIZABLE_COLUMNS.includes(column) && (
                <span
                  className="jte-col-resizer"
                  role="separator"
                  aria-orientation="vertical"
                  aria-label={t('tree.resizeColumn', { column })}
                  tabIndex={0}
                  onPointerDown={event => startResize(event, column)}
                  onDoubleClick={event => {
                    event.preventDefault();
                    event.stopPropagation();
                    resetColumnWidth(column);
                  }}
                  onKeyDown={event => onResizeKeyDown(event, column)}
                />
              )}
            </div>
          ))}
        </div>
        {displayRows.length === 0 ? (
          <div className="jte-empty" style={{ maxHeight }}>
            {emptyText ?? t('tree.noData')}
          </div>
        ) : (
          body
        )}
      </div>
      {menu !== null &&
        (() => {
          const node = editor.getNode(menu.nodeId);
          if (!node) return null;
          return (
            <div
              className="jte-context-menu"
              role="menu"
              style={{ left: menu.x, top: menu.y }}
              onMouseDown={event => event.stopPropagation()}
              onContextMenu={event => event.preventDefault()}
            >
              <button
                type="button"
                role="menuitem"
                className="jte-context-item"
                onClick={() => {
                  copyNode(node.id, 'path');
                  setMenu(null);
                }}
              >
                {t('tree.copyPath')}
              </button>
              <button
                type="button"
                role="menuitem"
                className="jte-context-item"
                onClick={() => {
                  copyNode(node.id, 'value');
                  setMenu(null);
                }}
              >
                {t('tree.copyValue')}
              </button>
            </div>
          );
        })()}
    </div>
  );
});
