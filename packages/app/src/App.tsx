// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_SCHEMA_DISPLAY,
  createEditor,
  detectFormat,
  formatPath,
  normalizeDisplaySettings,
  type DocFormat,
  type DocNode,
  type EditorModel,
  type SchemaDisplaySettings,
} from '@mdy-json-editor/core';
import { AppIcon, I18nProvider, EmbeddedJsonField, SchemaDiagram, useT, type LocaleCode, type TextLocation, type TextViewHandle } from '@mdy-json-editor/ui';
import { createFileProvider, suggestedName } from './fileProvider';
import { SettingsDialog, type YamlParserChoice } from './SettingsDialog';

/** Тема приложения: светлая, тёмная или как в системе. */
export type AppTheme = 'light' | 'dark' | 'system';

/** Системная тема предпочитает тёмную. */
const prefersDark = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches === true;

// Отдельный entry ./text: CodeMirror грузится лениво и не попадает в основной бандл.
const CodeEditor = lazy(() => import('@mdy-json-editor/ui/text').then(m => ({ default: m.CodeEditor })));

const SAMPLE = `{
  // Example document
  "name": "user",
  "age": 25,
  "tags": ["a", "b"],
  "address": { "city": "Berlin", "zip": "10115" }
}`;

type View = 'grid' | 'text' | 'split' | 'diagram';

export interface AppProps {
  /** Начальный текст документа (для тестов и встраивания); по умолчанию — демо-пример. */
  initialText?: string;
  /** Язык для тестов и встраивания; по умолчанию русский из настроек. */
  locale?: LocaleCode;
}

/** Причина, по которой диаграмму нельзя открыть из-за синтаксических ошибок; null — можно. */
export function cannotOpenDiagramMessage(editor: EditorModel): string | null {
  if (editor.valid) return null;
  const error = editor.diagnostics.find(diagnostic => diagnostic.severity === 'error');
  if (!error) return 'Cannot open the diagram: the document contains syntax errors';
  return `Cannot open the diagram: ${error.message} (line ${error.line}, column ${error.column})`;
}

const KIND_LABEL: Record<string, string> = {
  empty: 'empty',
  data: 'JSON / YAML',
  'json-schema': 'JSON Schema',
  openapi: 'OpenAPI',
};

/** Узел документа по пути схемы: ключи объекта и индексы массива. */
function nodeAtPath(editor: ReturnType<typeof createEditor>, path: (string | number)[]) {
  let node: DocNode | undefined = editor.getRows()[0];
  for (const segment of path) {
    if (!node) return null;
    node = node.children.find(child => (typeof segment === 'number' ? child.index === segment : child.key === segment));
  }
  return node ?? null;
}

function AppBody({ initialText, language, onLanguageChange }: AppProps & { language: LocaleCode; onLanguageChange: (next: LocaleCode) => void }) {
  const [provider] = useState(() => createFileProvider());
  const [editor] = useState(() => createEditor({ text: initialText ?? SAMPLE }));
  const [view, setView] = useState<View>('grid');
  const [format, setFormat] = useState<DocFormat>(editor.format);
  const [filePath, setFilePath] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [yamlParser, setYamlParser] = useState<YamlParserChoice>('yaml');
  const [theme, setTheme] = useState<AppTheme>('light');
  const { t: tr } = useT();
  // Настройки отображения Design View хранятся в приложении и переживают смену представления.
  const [diagramSettings, setDiagramSettings] = useState<SchemaDisplaySettings>(() =>
    normalizeDisplaySettings(DEFAULT_SCHEMA_DISPLAY),
  );
  // Выбранный в таблице узел — его путь показывается в строке состояния.
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  // Реакция на смену темы ОС при выборе «System».
  const [systemDark, setSystemDark] = useState(prefersDark);
  const [dragging, setDragging] = useState(false);
  const [version, setVersion] = useState(0);
  const textRef = useRef<TextViewHandle | null>(null);

  // Подписка на модель: версия нужна для бейджа типа документа и признака изменений.
  useEffect(() => editor.subscribe(() => setVersion(v => v + 1)), [editor]);

  // Признак изменений: текст отличается от сохранённого.
  useEffect(() => {
    const next = editor.dirty;
    setDirty(next);
    provider.setDirty(next);
  }, [editor, version, provider]);

  // Настройки при старте.
  useEffect(() => {
    if (!provider.available) return;
    void window.electronAPI?.readSettings().then(settings => {
      setYamlParser(settings.yamlParser);
      setTheme(settings.theme ?? 'light');
    });
  }, [provider]);

  // Системная тема: следим за сменой схемы ОС без перезапуска.
  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!media) return;
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const showText = useCallback((target: TextLocation) => {
    setView(v => (v === 'grid' || v === 'diagram' ? 'split' : v));
    setTimeout(() => textRef.current?.reveal(target.offset, target.length), 0);
  }, []);

  /** Переход к представлению; Diagram не открывается при синтаксических ошибках. */
  const changeView = useCallback(
    (mode: View) => {
      if (mode === 'diagram') {
        const error = cannotOpenDiagramMessage(editor);
        if (error) {
          const syntaxDetail = error.replace(/^Cannot open the diagram: /, '');
          setMessage(tr(error.includes('the document contains syntax errors') ? 'app.diagramSyntaxErrors' : 'app.diagramSyntaxError', error.includes('the document contains syntax errors') ? undefined : { message: syntaxDetail }));
          return;
        }
      }
      setView(mode);
    },
    [editor, tr],
  );

  /** Загружает документ в модель: формат по расширению, иначе по содержимому. */
  const loadDocument = useCallback(
    (text: string, path: string | null, name: string | null, detected: DocFormat | null) => {
      editor.setFormat(detected ?? detectFormat(text));
      editor.setText(text, { record: false });
      editor.markSaved();
      setFilePath(path);
      setFileName(name);
      setFormat(editor.format);
      setVersion(v => v + 1);
      setMessage(null);
    },
    [editor],
  );

  // В Electron при старте открываем эталонный документ из test-data, а не встроенный демо-пример.
  // В браузере без preload остаётся SAMPLE; оба файла test-data по-прежнему доступны в File → Open sample.
  useEffect(() => {
    if (!provider.available) return;
    let cancelled = false;
    void window.electronAPI
      ?.readSample('test-JSON.json')
      .then(doc => {
        if (!cancelled && doc) loadDocument(doc.text, doc.path, doc.name, doc.format);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [provider, loadDocument]);

  const open = useCallback(async () => {
    if (!provider.available) return;
    try {
      const doc = await provider.open();
      if (doc) loadDocument(doc.text, doc.path, doc.name, doc.format);
    } catch (error) {
      setMessage(tr('app.openFailed', { message: error instanceof Error ? error.message : String(error) }));
    }
  }, [provider, loadDocument, tr]);

  /** Открыть эталонный документ из test-data (меню File → Open sample). */
  const openSample = useCallback(
    async (name: 'test-JSON.json' | 'test-SCHEMA.json') => {
      if (!provider.available) return;
      try {
        const doc = await window.electronAPI?.readSample(name);
        if (doc) loadDocument(doc.text, doc.path, doc.name, doc.format);
        else setMessage(tr('app.sampleNotFound', { name }));
      } catch (error) {
        setMessage(tr('app.openFailed', { message: error instanceof Error ? error.message : String(error) }));
      }
    },
    [provider, loadDocument, tr],
  );

  const save = useCallback(async (): Promise<boolean> => {
    if (!provider.available) return false;
    try {
      if (filePath) {
        await provider.save(filePath, editor.text);
        editor.markSaved();
        setVersion(v => v + 1);
        provider.reportSaveResult(true);
        return true;
      }
      const saved = await provider.saveAs(editor.text, suggestedName(fileName, editor.format), editor.format);
      if (!saved) {
        provider.reportSaveResult(false);
        return false;
      }
      setFilePath(saved.path);
      setFileName(saved.name);
      editor.markSaved();
      setVersion(v => v + 1);
      provider.reportSaveResult(true);
      return true;
    } catch (error) {
      setMessage(tr('app.saveFailed', { message: error instanceof Error ? error.message : String(error) }));
      provider.reportSaveResult(false);
      return false;
    }
  }, [provider, filePath, fileName, editor, tr]);

  const saveAs = useCallback(async () => {
    if (!provider.available) return;
    try {
      const saved = await provider.saveAs(editor.text, suggestedName(fileName, editor.format), editor.format);
      if (!saved) return;
      setFilePath(saved.path);
      setFileName(saved.name);
      editor.markSaved();
      setVersion(v => v + 1);
    } catch (error) {
      setMessage(tr('app.saveFailed', { message: error instanceof Error ? error.message : String(error) }));
    }
  }, [provider, fileName, editor, tr]);

  /** Смена темы из меню: применяем и сохраняем. */
  const applyTheme = useCallback(async (next: AppTheme) => {
    setTheme(next);
    await window.electronAPI?.writeSettings({ theme: next });
  }, []);

  // Команды меню из main-процесса.
  useEffect(() => {
    if (!provider.available) return;
    return provider.onMenuCommand(command => {
      switch (command) {
        case 'file:open':
          void open();
          break;
        case 'file:sampleTestJson':
          void openSample('test-JSON.json');
          break;
        case 'file:sampleTestSchema':
          void openSample('test-SCHEMA.json');
          break;
        case 'file:save':
          void save();
          break;
        case 'file:saveAs':
          void saveAs();
          break;
        case 'file:settings':
          setSettingsOpen(true);
          break;
        case 'edit:undo':
          editor.undo();
          break;
        case 'edit:redo':
          editor.redo();
          break;
        case 'edit:expandAll':
          editor.expandAll();
          break;
        case 'edit:collapseAll':
          editor.collapseAll();
          break;
        case 'view:grid':
          setView('grid');
          break;
        case 'view:text':
          setView('text');
          break;
        case 'view:split':
          setView('split');
          break;
        case 'view:diagram':
          changeView('diagram');
          break;
        case 'view:themeLight':
          void applyTheme('light');
          break;
        case 'view:themeDark':
          void applyTheme('dark');
          break;
        case 'view:themeSystem':
          void applyTheme('system');
          break;
        default:
          break;
      }
    });
  }, [provider, open, openSample, save, saveAs, editor, applyTheme, changeView]);

  // Перетаскивание файла на окно.
  const onDrop = useCallback(
    async (event: React.DragEvent) => {
      event.preventDefault();
      setDragging(false);
      if (!provider.available) return;
      const file = event.dataTransfer.files[0];
      if (!file) return;
      const path = provider.pathForFile(file);
      if (!path) return;
      try {
        const doc = await provider.read(path);
        loadDocument(doc.text, doc.path, doc.name, doc.format);
      } catch (error) {
        setMessage(tr('app.openFailed', { message: error instanceof Error ? error.message : String(error) }));
      }
    },
    [provider, loadDocument, tr],
  );

  const saveSettings = async (value: YamlParserChoice, nextTheme: AppTheme, nextLanguage: LocaleCode) => {
    setYamlParser(value);
    setTheme(nextTheme);
    setSettingsOpen(false);
    onLanguageChange(nextLanguage);
    await window.electronAPI?.writeSettings({ yamlParser: value, theme: nextTheme, language: nextLanguage === 'en' ? 'en' : 'ru' });
  };

  /** Сохранение диаграммы схемы в SVG через диалог сохранения. */
  const exportSvg = async (svg: string) => {
    if (!provider.available) return;
    const base = (fileName ?? 'schema').replace(/\.[^.]+$/, '');
    const saved = await window.electronAPI?.saveDiagramSvg(svg, `${base}-diagram.svg`);
    if (saved) setMessage(tr('app.savedDiagram', { path: saved.path }));
  };

  const kind = editor.documentKind;
  /** Открыто ли выпадающее меню сплит-кнопки «Сохранить как». */
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const saveAsMenuRef = useRef<HTMLSpanElement | null>(null);

  // Клик вне выпадающего меню или Esc закрывает его.
  useEffect(() => {
    if (!saveAsOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target as HTMLElement).closest('.app-split')) setSaveAsOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSaveAsOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [saveAsOpen]);

  return (
    <div
      className={`app${dragging ? ' app-dragging' : ''}`}
      // Тема применяется ко всему окну: шапка, панели, строка состояния и поле.
      data-jte-theme={theme === 'system' ? (systemDark ? 'dark' : 'light') : theme}
      onDragOver={event => {
        if (!provider.available) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      {/* Верхний заголовок окна: drag-зона, слева бренд, по центру бейдж файла,
          справа — зазор под системные кнопки (env(titlebar-area-width)). */}
      <header className="app-titlebar">
        <span className="app-brand">
          <AppIcon />
          <strong>MDY JSON Editor</strong>
        </span>
        <span className={`app-doc-badge${dirty ? ' app-doc-dirty' : ''}`} title={filePath ?? undefined}>
          {fileName ?? tr('app.untitled')}
          {dirty && <span className="app-dirty-dot" aria-label={tr('app.unsavedChanges')} />}
        </span>
      </header>

      {/* Панель инструментов: файлы, история, формат, режимы, настройки. */}
      <div className="app-menubar">
        {provider.available && (
          <span className="app-toolbar" role="toolbar" aria-label={tr('app.fileActions')}>
            <button type="button" className="tool tool-icon" onClick={() => void open()} aria-label={tr('app.open')} title={`${tr('app.open')} (Ctrl+O)`}>
              📂
            </button>
            <button type="button" className="tool tool-icon" onClick={() => void save()} aria-label={tr('app.save')} title={`${tr('app.save')} (Ctrl+S)`} disabled={!dirty && filePath !== null}>
              💾
            </button>
            <span className="app-split" ref={saveAsMenuRef}>
              <button type="button" className="tool tool-icon" onClick={() => void saveAs()} aria-label={tr('app.saveAs')} title={`${tr('app.saveAs')} (Ctrl+Shift+S)`}>
                📝
              </button>
              <button
                type="button"
                className="tool tool-caret"
                aria-haspopup="menu"
                aria-expanded={saveAsOpen}
                aria-label={tr('app.saveAs')}
                title={`${tr('app.saveAs')} (Ctrl+Shift+S)`}
                onClick={() => setSaveAsOpen(value => !value)}
              >
                ▾
              </button>
              {saveAsOpen && (
                <span className="app-split-menu" role="menu">
                  <button type="button" role="menuitem" onClick={() => { setSaveAsOpen(false); void saveAs(); }}>
                    {tr('app.saveAs')}
                    <span className="app-split-hint">Ctrl+Shift+S</span>
                  </button>
                </span>
              )}
            </span>
            <span className="toolbar-sep" aria-hidden="true" />
            <button type="button" className="tool tool-icon" onClick={() => editor.undo()} disabled={!editor.canUndo} aria-label={tr('common.undo')} title={`${tr('common.undo')} (Ctrl+Z)`}>
              ↩
            </button>
            <button type="button" className="tool tool-icon" onClick={() => editor.redo()} disabled={!editor.canRedo} aria-label={tr('common.redo')} title={`${tr('common.redo')} (Ctrl+Y)`}>
              ↪
            </button>
          </span>
        )}
        <span className="view-switch" role="group" aria-label={tr('app.viewMode')}>
          {(['grid', 'text', 'split', 'diagram'] as View[]).map(mode => {
            // Диаграмма доступна только для схем: у обычных данных её нет.
            const isSchema = kind.kind === 'json-schema' || kind.kind === 'openapi';
            const disabled = mode === 'diagram' && !isSchema;
            return (
              <button
                key={mode}
                type="button"
                className="tool"
                aria-pressed={view === mode}
                disabled={disabled}
                title={disabled ? tr('app.diagramUnavailable') : undefined}
                onClick={() => changeView(mode)}
              >
                {tr(mode === 'grid' ? 'app.view.grid' : mode === 'text' ? 'app.view.text' : mode === 'split' ? 'app.view.split' : 'app.view.diagram')}
              </button>
            );
          })}
        </span>
        <label className="format-pick">
          {tr('app.format')}{' '}
          <select
            value={format}
            onChange={event => {
              const next = event.target.value as DocFormat;
              editor.setFormat(next);
              setFormat(next);
            }}
          >
            <option value="json">JSON</option>
            <option value="yaml">YAML</option>
          </select>
        </label>
        {provider.available && (
          <button type="button" className="tool" onClick={() => setSettingsOpen(true)} title={`${tr('app.settingsButton')} (Ctrl+,)`}>
            {tr('app.settingsButton')}
          </button>
        )}
      </div>

      {message && (
        <div className="app-banner" role="alert">
          {message}
          <button type="button" className="tool" onClick={() => setMessage(null)}>
            OK
          </button>
        </div>
      )}

      <main className={`app-main app-main-${view}`}>
        {view !== 'text' && view !== 'diagram' && (
          <section className="panel grid-panel" aria-label={tr('app.tableView')}>
            <EmbeddedJsonField
              editor={editor}
              maxHeight="none"
              label={tr('tree.untitled')}
              className="app-field"
              locale={language}
              onShowText={showText}
              onActiveChange={setActiveNodeId}
              hideUndoRedo
            />
          </section>
        )}
        {view === 'diagram' && (
          <section className="panel diagram-panel" aria-label={tr('app.diagramView')}>
            <SchemaDiagram
              editor={editor}
              height="100%"
              settings={diagramSettings}
              locale={language}
              onSettingsChange={setDiagramSettings}
              onShowText={path => {
                // Переход к месту схемы: показываем фрагмент узла в тексте.
                const target = nodeAtPath(editor, path);
                if (target) showText({ offset: target.range.start, length: target.range.nodeEnd - target.range.start });
              }}
              onExportSvg={svg => void exportSvg(svg)}
              onLoadProfile={async () => {
                if (!provider.available) return null;
                const doc = await provider.open();
                return doc ? { name: doc.name, text: doc.text } : null;
              }}
              onSaveProfile={async (text, suggestedName) => {
                if (!provider.available) return false;
                const saved = await provider.saveAs(text, suggestedName, 'json');
                return saved !== null;
              }}
              onAddExternalSchema={async () => {
                if (!provider.available) return null;
                const doc = await provider.open();
                return doc ? { name: doc.name, text: doc.text, path: doc.path } : null;
              }}
              onRefreshExternalSchema={async (name, path) => {
                if (!provider.available || !path) return null;
                const doc = await provider.read(path);
                return { name: doc.name || name, text: doc.text };
              }}
            />
          </section>
        )}
        {view !== 'grid' && view !== 'diagram' && (
          <section className="panel text-panel" aria-label={tr('app.textView')}>
            <Suspense fallback={<div className="panel-foot">{tr('app.loadingTextEditor')}</div>}>
              <CodeEditor editor={editor} ref={textRef} className="app-code" />
            </Suspense>
          </section>
        )}
      </main>

      <footer className="app-status" role="status" aria-label={tr('app.statusBar')}>
        <span className="app-status-kind" title={tr('app.statusKind')}>
          {editor.format.toUpperCase()} · {KIND_LABEL[kind.kind] ?? kind.kind}
          {kind.version ? ` ${kind.version}` : ''}
        </span>
        <span className="app-status-path" title={filePath ?? undefined}>
          {filePath ?? tr('app.notSaved')}
        </span>
        {activeNodeId && (
          <span className="app-status-node" title={tr('app.statusNode')}>
            {formatPath(editor.getNode(activeNodeId)?.getPath() ?? [])}
          </span>
        )}
      </footer>

      {dragging && <div className="app-drop">{tr('app.dropFile')}</div>}

      <SettingsDialog
        open={settingsOpen}
        value={yamlParser}
        language={language}
        theme={theme}
        onSave={(value, nextTheme, nextLanguage) => void saveSettings(value, nextTheme, nextLanguage)}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}

export default function App({ initialText, locale }: AppProps = {}) {
  const [language, setLanguage] = useState<LocaleCode>(locale ?? 'ru');
  useEffect(() => {
    if (locale !== undefined || !window.electronAPI) return;
    void window.electronAPI.readSettings?.().then(settings => setLanguage(settings.language === 'en' ? 'en' : 'ru'));
  }, [locale]);
  return (
    <I18nProvider locale={language}>
      <AppBody initialText={initialText} language={language} onLanguageChange={setLanguage} />
    </I18nProvider>
  );
}
