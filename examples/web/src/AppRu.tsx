// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  DEFAULT_SCHEMA_DISPLAY,
  createEditor,
  normalizeDisplaySettings,
  type SchemaDisplaySettings,
} from '@mdy-json-editor/core';
import { I18nProvider, EmbeddedJsonField, JsonFieldTrigger, SchemaDiagram } from '@mdy-json-editor/ui';
import shotPanel1Open from './assets/shot-panel-1-open.png';
import shotPanel2Open from './assets/shot-panel-2-open.png';
import shotPanel3 from './assets/shot-panel-3.png';
import shotPanel4 from './assets/shot-panel-4.png';
import shotPanel5 from './assets/shot-panel-5.png';
import shotPanel6 from './assets/shot-panel-6.png';
import shotCell2 from './assets/shot-cell-2.png';
import shotCell6 from './assets/shot-cell-6.png';
import shotCell7 from './assets/shot-cell-7.png';
import { CodeEditor } from '@mdy-json-editor/ui/text';
import { configYaml, petstoreJson, petstoreYaml, testJson, testSchema, usersJson } from './data/documents';
import { EmbeddedJsonField as WebEmbeddedJsonField, registerLocale, en } from '@mdy-json-editor/web-embed';
import '@mdy-json-editor/web-embed/yaml';
import { createYamlEditor, type EditorModel as WebEmbedEditorModel } from '@mdy-json-editor/web-embed/yaml';
import { CodeEditor as WebEmbedCodeEditor } from '@mdy-json-editor/web-embed/text';
import '@mdy-json-editor/web-embed/styles.css';
import '@mdy-json-editor/web-embed/styles/light.css';
import '@mdy-json-editor/web-embed/styles/dark.css';
import '@mdy-json-editor/ui/dialog/styles.css';
import { rawDocumentPreview } from './rawText';

const SAMPLES = [
  { id: 'test-json', label: 'test-JSON.json (test-data)', text: testJson },
  { id: 'test-schema', label: 'test-SCHEMA.json (test-data)', text: testSchema },
  { id: 'config', label: 'Config (YAML)', text: configYaml },
  { id: 'petstore-yaml', label: 'Petstore (YAML)', text: petstoreYaml },
  { id: 'petstore-json', label: 'Petstore (JSON)', text: petstoreJson },
  { id: 'users', label: 'Users (JSON)', text: usersJson },
] as const;

/** Тема поля: светлая по умолчанию или тёмная. */
type ThemeName = 'light' | 'dark';

// Registering a dictionary is a public, code-free way to add another interface language.
registerLocale('fr', { ...en, 'field.documentType': 'Type de document' });

type ShotImage = string;

/** Opens a screenshot thumbnail at full size in a native, theme-friendly modal. */
function ShotDialog({ shot, onClose }: { shot: { src: ShotImage; alt: string; title?: string } | null; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!shot) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shot, onClose]);
  if (!shot) return null;
  return (
    <div className="shot-backdrop" role="presentation" onMouseDown={event => event.target === event.currentTarget && onClose()}>
      <div className="shot-dialog" role="dialog" aria-modal="true" aria-label={shot.title ?? shot.alt}>
        <div className="shot-dialog-head">
          <div>
            {shot.title && <div className="shot-dialog-title">{shot.title}</div>}
            <div className="shot-dialog-note">{shot.alt}</div>
          </div>
          <button type="button" ref={closeRef} className="shot-close" onClick={onClose} aria-label="Закрыть скриншот">×</button>
        </div>
        <div className="shot-dialog-body">
          <img src={shot.src} alt={shot.alt} />
        </div>
      </div>
    </div>
  );
}

/** Screenshot thumbnail + short description, visible even while its disclosure is collapsed. */
function ShotPreview({ src, alt, title, caption, onOpen }: { src: ShotImage; alt: string; title?: string; caption?: string; onOpen: (shot: { src: ShotImage; alt: string; title?: string }) => void }) {
  return (
    <div className="demo-preview-row">
      {caption && <p className="shot-caption">{caption}</p>}
      <button type="button" className="shot-preview" title="Открыть скриншот" onClick={() => onOpen({ src, alt, title })} aria-label={`Open screenshot: ${title ?? alt}`}>
        <img src={src} alt={alt} loading="lazy" />
      </button>
    </div>
  );
}

/** Compact accessible disclosure: summary toggles an explicit region; preview is shown only when closed. */
function DemoPanel({ title, note, wide = false, id, preview, children }: { title: ReactNode; note?: ReactNode; wide?: boolean; id?: string; preview?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className={`panel panel-first-level demo-details${wide ? ' panel-wide' : ''}`} id={id}>
      <button type="button" className="panel-summary" aria-expanded={open} onClick={() => setOpen(value => !value)}>{title}</button>
      {!open && preview}
      {open && <div className="panel-body">{children}</div>}
    </section>
  );
}

/** Compact accessible example tile: the screenshot is visible only while the interactive demo is collapsed. */
function DemoCell({ title, preview, children }: { title: ReactNode; preview: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="demo-cell">
      <button type="button" className="demo-subtitle" aria-expanded={open} onClick={() => setOpen(value => !value)}>{title}</button>
      {!open && preview}
      {open && <div className="demo-cell-body">{children}</div>}
    </section>
  );
}

/** Read-only, truncated raw JSON shown directly below a demo editor field. */
function RawTextArea({ text, format = 'auto', label = 'Raw JSON text', className }: { text: string; format?: 'json' | 'yaml' | 'auto'; label?: string; className?: string }) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    const area = ref.current;
    if (!area) return;
    const field = area.previousElementSibling;
    const matchField = () => {
      if (field instanceof HTMLElement) area.style.height = `${field.getBoundingClientRect().height}px`;
    };
    matchField();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(matchField) : null;
    if (observer && field) observer.observe(field);
    window.addEventListener('resize', matchField);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', matchField);
    };
  }, []);
  return (
    <textarea
      ref={ref}
      className={`raw-textarea${className ? ` ${className}` : ''}`}
      aria-label={label}
      title={label}
      readOnly
      value={rawDocumentPreview(text, format)}
      spellCheck={false}
      rows={4}
    />
  );
}

export default function App() {
  const [sampleId, setSampleId] = useState<(typeof SAMPLES)[number]['id']>('test-json');
  const sample = SAMPLES.find(s => s.id === sampleId) ?? SAMPLES[0];

  // Встроенный редактор с управляемым полем (пример 3.1): текст хранится в состоянии страницы.
  const [controlledText, setControlledText] = useState<string>(sample.text);
  // Неуправляемое поле: модель создаётся один раз, текст живёт в ней.
  const [model] = useState(() => createEditor({ text: sample.text, defaultDepth: 0 }));
  // Схема для диаграммы — эталонная test-SCHEMA.json из test-data.
  const [schemaModel] = useState(() => createEditor({ text: testSchema, defaultDepth: 0 }));
  const [webEmbedYaml, setWebEmbedYaml] = useState<string>(configYaml);
  const [webEmbedText, setWebEmbedText] = useState<string>(testJson);
  const [webEmbedModel] = useState<WebEmbedEditorModel>(() => createYamlEditor({ text: configYaml, defaultDepth: 0 }));
  const [diagramSettings, setDiagramSettings] = useState<SchemaDisplaySettings>(() =>
    normalizeDisplaySettings(DEFAULT_SCHEMA_DISPLAY),
  );
  const [readOnly, setReadOnly] = useState(false);
  const [theme, setTheme] = useState<ThemeName>('light');
  const [shot, setShot] = useState<{ src: ShotImage; alt: string; title?: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingFileRef = useRef<((file: File | null) => void) | null>(null);

  /** Открывает системный выбор файла и возвращает выбранный файл (или null при отмене). */
  const pickFile = (accept: string): Promise<File | null> =>
    new Promise(resolve => {
      const input = fileInputRef.current;
      if (!input) {
        resolve(null);
        return;
      }
      pendingFileRef.current = resolve;
      input.accept = accept;
      input.value = '';
      input.click();
    });

  /** Скачивает текст файлом (профиль настроек). */
  const downloadText = (name: string, text: string): boolean => {
    if (typeof URL.createObjectURL !== 'function') return false;
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
    return true;
  };

  const load = (id: (typeof SAMPLES)[number]['id']) => {
    const next = SAMPLES.find(s => s.id === id) ?? SAMPLES[0];
    setSampleId(id);
    setControlledText(next.text);
    model.setText(next.text, { record: false });
  };

  const controlledKind = useMemo(() => controlledText.length, [controlledText]);
  const openShot = (nextShot: { src: ShotImage; alt: string; title?: string }) => setShot(nextShot);

  return (
    <I18nProvider locale="ru">
    <div className="page" data-jte-theme={theme}>
      <header className="page-head">
        <h1>MDY JSON Editor — примеры использования в WEB-приложениях</h1>
        <p className="page-note">
          Примеры вариантов встраивания компонентов <code>EmbeddedJsonField</code>, <code>JsonFieldTrigger</code>, <code>JsonFieldDialog</code>, <code>SchemaDiagram</code>, <code>CodeEditor</code> и <code>I18nProvider</code> из пакетов <code>@mdy-json-editor/web-embed</code>, <code>@mdy-json-editor/ui</code> и <code>@mdy-json-editor/core</code> в обычную веб-страницу.
        </p>
        <a className="mui-link" href="./mui-ru.html">Пример MUI</a>
        <a className="mui-link" href="./index-en.html">English</a>
      </header>

      <div className="page-toolbar" role="toolbar" aria-label="Настройки примеров">
        <div className="page-controls">
          <label>
            Пример{' '}
            <select value={sampleId} onChange={event => load(event.target.value as (typeof SAMPLES)[number]['id'])}>
              {SAMPLES.map(s => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input type="checkbox" checked={readOnly} onChange={event => setReadOnly(event.target.checked)} /> Только чтение
          </label>
          <label>
            Тема{' '}
            <select value={theme} onChange={event => setTheme(event.target.value as ThemeName)}>
              <option value="light">Светлая (по умолчанию)</option>
              <option value="dark">Тёмная</option>
            </select>
          </label>
        </div>
      </div>

      <main className="page-main">
        <DemoPanel title={<>
JSON/YAML редактор. Обзор возможностей пакета @mdy-json-editor/web-embed</>} preview={<ShotPreview src={shotPanel5} alt="Обзор пакета web-embed" title="Обзор пакета @mdy-json-editor/web-embed" caption="Возможности пакета web-embed: встраивание и диалог, управляемое поле и поле на модели, YAML, текст CodeMirror, локализация и лёгкий вход UI." onOpen={openShot} />} wide id="web-embed-demo">          <p className="panel-note">
            <code>@mdy-json-editor/web-embed</code> дополняет поле из <code>ui</code> YAML, диалогом, текстовым редактором и локализацией. Здесь собраны все примеры пакета: встроенный редактор и диалог, управляемое поле и модель, затем дополнительные возможности.
          </p>
          <div className="demo-grid">
            <DemoCell title={<>1. Встраиваемый редактор — <code>JsonFieldTrigger</code></>} preview={<ShotPreview src={shotPanel1Open} alt="Встраиваемый редактор" title="Встраиваемый редактор" caption="Режим встраивания редактора в страницу: JSON-строка остаётся в поле, а таблица редактирования раскрывается прямо под ним." onOpen={openShot} />}>
              <p className="panel-note">
                <code>&lt;JsonFieldTrigger mode="inline" /&gt;</code> создаёт однострочное поле с кнопкой ⋯. В поле показываются формат JSON-объекта и число строк (например, «JSON · строк: 1342»), а кнопка ⋯ раскрывает таблицу редактора прямо под полем.
              </p>
              <JsonFieldTrigger
                mode="inline"
                value={controlledText}
                onChange={setControlledText}
                label="Документ"
                readOnly={readOnly}
                fieldProps={{ defaultDepth: 0 }}
              />
              <RawTextArea text={controlledText} label="Исходный JSON для встроенного триггера" />
            </DemoCell>
            <DemoCell title={<>2. Диалог в модальном окне — <code>JsonFieldTrigger</code> и <code>JsonFieldDialog</code></>} preview={<ShotPreview src={shotPanel2Open} alt="Диалог в модальном окне" title="Диалог в модальном окне" caption="Режим с диалоговым окном: кнопка ⋯ открывает таблицу в модальном окне. Отдельный вход @mdy-json-editor/web-embed/dialog даёт компонент JsonFieldDialog; правки сохраняются кнопками «Применить» или «OK»." onOpen={openShot} />}>
              <p className="panel-note">
                <code>&lt;JsonFieldTrigger mode="dialog" /&gt;</code> создаёт такое же однострочное поле с кнопкой ⋯, но кнопка открывает таблицу редактора с JSON-объектом в модальном окне.
              </p>
              <JsonFieldTrigger
                mode="dialog"
                value={controlledText}
                onChange={setControlledText}
                label="Документ"
                readOnly={readOnly}
                title="Редактировать документ"
                fieldProps={{ defaultDepth: 0 }}
              />
              <RawTextArea text={controlledText} label="Исходный JSON для диалогового триггера" />
            </DemoCell>
            <DemoCell title={<>3. Встроенный редактор с управляемым полем — <code>EmbeddedJsonField</code></>} preview={<ShotPreview src={shotPanel3} alt="Встроенный редактор с управляемым полем" title="Встроенный редактор с управляемым полем" caption="Режим встроенного редактора: поле с JSON отсутствует, его содержимое отображается непосредственно в редакторе, встроенном в страницу. При этом управляемое поле только получает текст из состояния страницы через value и сообщает об изменениях через onChange. В примере controlledText хранит строку JSON: когда её меняет поле, меняется и состояние, а onChange общий с другими примерами, поэтому их значения синхронизируются." onOpen={openShot} />}>
              <p className="panel-note">
                <code>&lt;EmbeddedJsonField value=&#123;text&#125; onChange=&#123;setText&#125; /&gt;</code> показывает JSON-объект прямо на странице, без промежуточного однострочного поля. Текст JSON-объекта хранится в состоянии страницы: оно передаётся в поле через <code>value</code>, а изменения через <code>onChange</code> возвращаются в состояние. Сейчас в состоянии страницы {controlledKind} символов.
              </p>
              <EmbeddedJsonField
                value={controlledText}
                onChange={setControlledText}
                format="auto"
                label="Документ"
                readOnly={readOnly}
                maxHeight={420}
                defaultDepth={0}
              />
              <RawTextArea text={controlledText} label="Исходный JSON управляемого поля" />
            </DemoCell>
            <DemoCell title={<>4. Встроенный редактор с неуправляемым полем — <code>EmbeddedJsonField</code></>} preview={<ShotPreview src={shotPanel4} alt="Встроенный редактор с неуправляемым полем" title="Встроенный редактор с неуправляемым полем" caption="Режим встроенного редактора: поле с JSON отсутствует, его содержимое отображается непосредственно в редакторе, встроенном в страницу. Неуправляемое поле в этом примере работает через модель model: ей владеет страница, но поле само читает из неё документ, применяет правки и перерисовывается по её событиям — у него нет ни value, ни onChange. Выбор образца также записывает новый текст прямо в модель." onOpen={openShot} />}>
              <p className="panel-note">
                <code>createEditor()</code> создаёт модель <code>editor</code>, а <code>&lt;EmbeddedJsonField editor=&#123;editor&#125; /&gt;</code> встраивает редактор JSON-объекта в страницу. Текст JSON-объекта хранится в модели: поле читает из неё документ и возвращает туда правки; раскрытие веток и история отмены тоже хранятся в модели.
              </p>
              <EmbeddedJsonField editor={model} format="auto" label="Документ" readOnly={readOnly} maxHeight={420} defaultDepth={0} />
              <RawTextArea text={model.text} label="Исходный JSON поля на модели" />
              <p className="panel-note">
                Текстовый просмотр с подсветкой JSON: <code>allowTextToggle</code> + <code>textRenderer</code>.
              </p>
              <EmbeddedJsonField
                editor={model}
                format="auto"
                label="Документ с текстовым просмотром"
                readOnly={readOnly}
                maxHeight={420}
                defaultDepth={0}
                allowTextToggle
                textRenderer={editor => <CodeEditor editor={editor} readOnly={readOnly} />}
              />
              <RawTextArea text={model.text} label="Исходный JSON текстового поля" />
            </DemoCell>
          </div>
          <div className="demo-grid">
            <DemoCell title={<>5. Подключаемый синтаксис YAML — <code>@mdy-json-editor/web-embed/yaml</code></>} preview={<ShotPreview src={shotCell2} alt="Подключаемый синтаксис YAML" title="Подключаемый синтаксис YAML" caption="Для работы с YAML подключите @mdy-json-editor/web-embed/yaml до EmbeddedJsonField и укажите format=&quot;yaml&quot; — по умолчанию редактор работает с JSON." onOpen={openShot} />}>
              <p className="panel-note">Чтобы поле понимало YAML, подключите вход <code>@mdy-json-editor/web-embed/yaml</code> до первого показа поля: <code>import '@mdy-json-editor/web-embed/yaml'</code>. Затем укажите <code>format="yaml"</code>, чтобы поле работало с YAML, а не с JSON.</p>
              <WebEmbeddedJsonField value={webEmbedYaml} onChange={setWebEmbedYaml} format="yaml" label="Документ YAML (web-embed)" locale="ru" maxHeight={280} defaultDepth={0} />
              <RawTextArea text={webEmbedYaml} format="yaml" label="Исходный JSON для YAML-примера web-embed" />
            </DemoCell>
            <DemoCell title={<>6. Подсветка синтаксиса посредством CodeMirror — <code>@mdy-json-editor/web-embed/text</code></>} preview={<ShotPreview src={shotCell6} alt="Подсветка синтаксиса посредством CodeMirror" title="Подсветка синтаксиса посредством CodeMirror" caption="CodeEditor из @mdy-json-editor/web-embed/text показывает документ как исходный код с подсветкой синтаксиса." onOpen={openShot} />}>
              <p className="panel-note"><code>CodeEditor</code> из <code>@mdy-json-editor/web-embed/text</code> показывает JSON-объект как исходный код с подсветкой синтаксиса. CodeMirror подключается только для этого редактора: его зависимости не входят в основной пакет и устанавливаются отдельно.</p>
              <WebEmbedCodeEditor editor={webEmbedModel} ariaLabel="Текст web-embed" />
            </DemoCell>
            <DemoCell title={<>7. Локализация</>} preview={<ShotPreview src={shotCell7} alt="Локализация" title="Локализация" caption="Для всего дерева компонентов можно задать язык интерфейса через I18nProvider из пакета @mdy-json-editor/web-embed/dialog. Атрибут locale устанавливает язык интерфейса. В messages можно передать текст отдельных подписей, например перевести одно поле на немецкий; недостающие подписи возьмутся из русского словаря." onOpen={openShot} />}>
              <p className="panel-note">Выше по умолчанию используется <code>locale="ru"</code>; частичные словари передаются в <code>messages=&#123;&#123; de: ... &#125;&#125;</code>. Отсутствующие ключи берутся из русского словаря.</p>
              <WebEmbeddedJsonField value={webEmbedText} onChange={setWebEmbedText} label="Свой словарь (de)" locale="de" messages={{ de: { 'field.documentType': 'Dokumenttyp' } }} maxHeight={220} defaultDepth={0} />
              <RawTextArea text={webEmbedText} label="Исходный JSON поля со своим словарём" />
              <WebEmbeddedJsonField value={webEmbedText} onChange={setWebEmbedText} label="Зарегистрированный словарь (fr)" locale="fr" maxHeight={220} defaultDepth={0} />
              <RawTextArea text={webEmbedText} label="Исходный JSON поля с зарегистрированным словарём" />
            </DemoCell>
          </div>
        </DemoPanel>

        <DemoPanel title={<>
Диаграмма JSON-схемы. Обзор возможностей пакета @mdy-json-editor/ui</>} preview={<ShotPreview src={shotPanel6} alt="Диаграмма JSON-схемы" title="Диаграмма JSON-схемы" caption="Design View строит граф схемы с деревом полей, масштабом, настройками и управлением схемами." onOpen={openShot} />}>          <p className="panel-note">
            <code>&lt;SchemaDiagram editor=&#123;editor&#125; /&gt;</code> — Design View для редактирования json-схем, позволяет: редактировать элементы, типы, ограничения и свойства, управляет версиями и внешними схемами, вид можно изменять через настройки и профили.
          </p>
          <SchemaDiagram
            editor={schemaModel}
            height="640px"
            settings={diagramSettings}
            onSettingsChange={setDiagramSettings}
            onLoadProfile={async () => {
              const file = await pickFile('.json');
              return file ? { name: file.name, text: await file.text() } : null;
            }}
            onSaveProfile={async (text, suggestedName) => downloadText(suggestedName, text)}
            onAddExternalSchema={async () => {
              const file = await pickFile('.json,.yaml,.yml');
              return file ? { name: file.name, text: await file.text(), path: null } : null;
            }}
            onRefreshExternalSchema={async () => {
              const file = await pickFile('.json,.yaml,.yml');
              return file ? { name: file.name, text: await file.text() } : null;
            }}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.yaml,.yml"
            style={{ display: 'none' }}
            onChange={event => {
              const file = event.target.files?.[0] ?? null;
              const resolve = pendingFileRef.current;
              pendingFileRef.current = null;
              resolve?.(file);
            }}
          />
        </DemoPanel>
      </main>

      <ShotDialog shot={shot} onClose={() => setShot(null)} />
    </div>
    </I18nProvider>
  );
}
