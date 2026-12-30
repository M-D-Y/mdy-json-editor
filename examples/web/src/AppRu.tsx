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
import { I18nProvider, EmbeddedJsonField, JsonFieldDialog, JsonFieldTrigger, SchemaDiagram } from '@mdy-json-editor/ui';
import shotPanel1Open from './assets/shot-panel-1-open.png';
import shotPanel2Open from './assets/shot-panel-2-open.png';
import shotPanel3 from './assets/shot-panel-3.png';
import shotPanel4 from './assets/shot-panel-4.png';
import shotPanel5 from './assets/shot-panel-5.png';
import shotPanel6 from './assets/shot-panel-6.png';
import shotCell1 from './assets/shot-cell-1.png';
import shotCell2 from './assets/shot-cell-2.png';
import shotCell3 from './assets/shot-cell-3.png';
import shotCell4 from './assets/shot-cell-4.png';
import shotCell5 from './assets/shot-cell-5.png';
import shotCell6 from './assets/shot-cell-6.png';
import shotCell7 from './assets/shot-cell-7.png';
import shotCell8 from './assets/shot-cell-8.png';
import shotCell9 from './assets/shot-cell-9.png';
import { EmbeddedJsonField as UiEmbeddedJsonField } from '@mdy-json-editor/ui/embedded-json-field';
import { CodeEditor } from '@mdy-json-editor/ui/text';
import { configYaml, petstoreJson, petstoreYaml, testJson, testSchema, usersJson } from './data/documents';
import { EmbeddedJsonField as WebEmbeddedJsonField, registerLocale, en } from '@mdy-json-editor/web-embed';
import '@mdy-json-editor/web-embed/yaml';
import { createYamlEditor, type EditorModel as WebEmbedEditorModel } from '@mdy-json-editor/web-embed/yaml';
import { JsonFieldDialog as WebEmbedDialog, JsonFieldTrigger as WebEmbedTrigger } from '@mdy-json-editor/web-embed/dialog';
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

/** Тема поля: светлая по умолчанию, тёмная или своя (data-jte-theme="brand"). */
type ThemeName = 'light' | 'dark' | 'brand';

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

/** Compact accessible disclosure: summary toggles an explicit region; preview stays visible when closed. */
function DemoPanel({ title, note, wide = false, id, preview, children }: { title: ReactNode; note?: ReactNode; wide?: boolean; id?: string; preview?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className={`panel demo-details${wide ? ' panel-wide' : ''}`} id={id}>
      <button type="button" className="panel-summary" aria-expanded={open} onClick={() => setOpen(value => !value)}>{title}</button>
      {preview}
      {open && <div className="panel-body">{children}</div>}
    </section>
  );
}

/** Compact accessible example tile: the screenshot stays visible while the interactive demo is collapsed. */
function DemoCell({ title, preview, children }: { title: ReactNode; preview: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="demo-cell">
      <button type="button" className="demo-subtitle" aria-expanded={open} onClick={() => setOpen(value => !value)}>{title}</button>
      {preview}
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

  // Управляемое поле: текст хранится в состоянии страницы.
  const [controlledText, setControlledText] = useState<string>(sample.text);
  // Неуправляемое поле: модель создаётся один раз, текст живёт в ней.
  const [model] = useState(() => createEditor({ text: sample.text, defaultDepth: 0 }));
  // Схема для диаграммы — эталонная test-SCHEMA.json из test-data.
  const [schemaModel] = useState(() => createEditor({ text: testSchema, defaultDepth: 0 }));
  const [webEmbedText, setWebEmbedText] = useState<string>(testJson);
  const [webEmbedYaml, setWebEmbedYaml] = useState<string>(configYaml);
  const [webEmbedModel] = useState<WebEmbedEditorModel>(() => createYamlEditor({ text: configYaml, defaultDepth: 0 }));
  const [webEmbedDialogOpen, setWebEmbedDialogOpen] = useState(false);
  const [diagramSettings, setDiagramSettings] = useState<SchemaDisplaySettings>(() =>
    normalizeDisplaySettings(DEFAULT_SCHEMA_DISPLAY),
  );
  const [readOnly, setReadOnly] = useState(false);
  const [theme, setTheme] = useState<ThemeName>('light');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [shot, setShot] = useState<{ src: ShotImage; alt: string; title?: string } | null>(null);
  const openButton = useRef<HTMLButtonElement | null>(null);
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
        <h1>MDY JSON Editor — встраивание в веб</h1>
        <p className="page-note">
          Поле <code>EmbeddedJsonField</code> из <code>@mdy-json-editor/web-embed</code> на обычной веб-странице.
        </p>
        <a className="mui-link" href="./mui-ru.html">
          Пример MUI <span aria-hidden="true">→</span>
        </a>
        <a className="mui-link" href="./index-en.html">English</a>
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
              <option value="brand">Своя тема</option>
            </select>
          </label>
          <button
            type="button"
            ref={openButton}
            onClick={() => setDialogOpen(true)}
            title="Открыть то же значение в модальном диалоге"
          >
            Открыть в диалоге
          </button>
        </div>
      </header>

      <main className="page-main">
        <DemoPanel title={<>
Поле с кнопкой — встроенный редактор (пример 1)</>} preview={<ShotPreview src={shotPanel1Open} alt="Поле с кнопкой — встроенный редактор" title="Поле с кнопкой — встроенный редактор" caption="Встроенный редактор: сводка остаётся в поле, а таблица открывается прямо под ним." onOpen={openShot} />}>          <p className="panel-note">
            <code>&lt;JsonFieldTrigger mode="inline" /&gt;</code> — поле показывает сводку документа; кнопка ⋯
            открывает редактор прямо под ним.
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
        </DemoPanel>

        <DemoPanel title={<>
Поле с кнопкой — диалог (пример 2)</>} preview={<ShotPreview src={shotPanel2Open} alt="Поле с кнопкой — диалог" title="Поле с кнопкой — диалог" caption="То же поле в режиме диалога: кнопка ⋯ открывает таблицу в модальном окне." onOpen={openShot} />}>          <p className="panel-note">
            <code>&lt;JsonFieldTrigger mode="dialog" /&gt;</code> — то же поле; кнопка ⋯ открывает редактор в
            модальном диалоге.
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
        </DemoPanel>

        <DemoPanel title={<>
Управляемое поле</>} preview={<ShotPreview src={shotPanel3} alt="Управляемое поле" title="Управляемое поле" caption="Управляемое EmbeddedJsonField: значение хранится в состоянии страницы; нажмите стрелку корня, чтобы увидеть строки." onOpen={openShot} />}>          <p className="panel-note">
            <code>&lt;EmbeddedJsonField value=&#123;text&#125; onChange=&#123;setText&#125; /&gt;</code> — {controlledKind} символов в состоянии страницы.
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
        </DemoPanel>

        <DemoPanel title={<>
Неуправляемое поле (модель)</>} preview={<ShotPreview src={shotPanel4} alt="Неуправляемое поле (модель)" title="Неуправляемое поле (модель)" caption="EmbeddedJsonField на модели хранит раскрытие и историю отмены; второе поле добавляет текстовый просмотр." onOpen={openShot} />}>          <p className="panel-note">
            <code>createEditor()</code> + <code>&lt;EmbeddedJsonField editor=&#123;editor&#125; /&gt;</code> — раскрытие и история хранятся в модели.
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
        </DemoPanel>

        <DemoPanel title={<>
Пакет web-embed — @mdy-json-editor/web-embed</>} preview={<ShotPreview src={shotPanel5} alt="Обзор пакета web-embed" title="Обзор пакета web-embed" caption="Лёгкий пакет: управляемый JSON, подключаемый YAML, окно, триггер, текст CodeMirror и локализация." onOpen={openShot} />} wide id="web-embed-demo">          <p className="panel-note">
            Все документированные способы подключения лёгкого пакета. <code>EmbeddedJsonField</code> на основном входе работает только с JSON; YAML подключается ниже через <code>./yaml</code>; стили загружены из <code>@mdy-json-editor/web-embed/styles.css</code> и пресетов светлой и тёмной темы.
          </p>
          <div className="demo-grid">
            <DemoCell title={<>1. Управляемый JSON — основной вход (рекомендуется)</>} preview={<ShotPreview src={shotCell1} alt="Controlled JSON — main entry" title="Controlled JSON — main entry" caption="EmbeddedJsonField хранит JSON в состоянии страницы." onOpen={openShot} />}>
              <p className="panel-note"><code>import &#123; EmbeddedJsonField &#125; from '@mdy-json-editor/web-embed'</code>. The host page owns the string.</p>
              <WebEmbeddedJsonField value={webEmbedText} onChange={setWebEmbedText} label="Web-embed: JSON-документ" locale="ru" maxHeight={280} defaultDepth={0} />
              <RawTextArea text={webEmbedText} label="Исходный JSON основного входа web-embed" />
            </DemoCell>
            <DemoCell title={<>2. Подключаемый YAML — <code>@mdy-json-editor/web-embed/yaml</code></>} preview={<ShotPreview src={shotCell2} alt="Подключаемый YAML" title="Подключаемый YAML" caption="Импорт ./yaml регистрирует YAML до первого рендера поля." onOpen={openShot} />}>
              <p className="panel-note"><code>import '@mdy-json-editor/web-embed/yaml'</code> registers YAML before the first field render. <code>format="yaml"</code> pins the syntax.</p>
              <WebEmbeddedJsonField value={webEmbedYaml} onChange={setWebEmbedYaml} format="yaml" label="Документ YAML (web-embed)" locale="ru" maxHeight={280} defaultDepth={0} />
              <RawTextArea text={webEmbedYaml} format="yaml" label="Исходный JSON для YAML-примера web-embed" />
            </DemoCell>
            <DemoCell title={<>3. Режим на модели — <code>createYamlEditor()</code></>} preview={<ShotPreview src={shotCell3} alt="Режим на модели" title="Режим на модели" caption="createYamlEditor() хранит раскрытие и историю отмены в модели." onOpen={openShot} />}>
              <p className="panel-note"><code>const model = createYamlEditor(...)</code>; <code>&lt;EmbeddedJsonField editor=&#123;model&#125; /&gt;</code>. Expansion and undo history live in the model.</p>
              <WebEmbeddedJsonField editor={webEmbedModel} format="auto" label="Документ на модели" locale="ru" maxHeight={260} defaultDepth={0} />
              <RawTextArea text={webEmbedModel.text} label="Исходный JSON поля web-embed на модели" />
            </DemoCell>
            <DemoCell title={<>4. Подключаемое модальное окно — <code>@mdy-json-editor/web-embed/dialog</code></>} preview={<ShotPreview src={shotCell4} alt="Подключаемое модальное окно" title="Подключаемое модальное окно" caption="Вход dialog открывает таблицу в модальном окне." onOpen={openShot} />}>
              <p className="panel-note"><code>JsonFieldDialog</code> открывает таблицу в модальном окне; правки сохраняются кнопками «Применить» или «OK».</p>
              <button type="button" onClick={() => setWebEmbedDialogOpen(true)}>Открыть диалог web-embed</button>
              <WebEmbedDialog open={webEmbedDialogOpen} value={webEmbedText} onChange={setWebEmbedText} onClose={() => setWebEmbedDialogOpen(false)} title="Диалог web-embed" locale="ru" defaultDepth={0} />
            </DemoCell>
            <DemoCell title={<>5. Подключаемый триггер — встроенный и диалоговый режимы</>} preview={<ShotPreview src={shotCell5} alt="Подключаемый триггер" title="Подключаемый триггер" caption="JsonFieldTrigger открывает поле под сводкой или в диалоге." onOpen={openShot} />}>
              <p className="panel-note"><code>JsonFieldTrigger mode="inline"</code> открывается под сводкой; <code>mode="dialog"</code> — в модальном окне.</p>
              <WebEmbedTrigger value={webEmbedText} onChange={setWebEmbedText} mode="inline" label="Встроенный триггер" fieldProps={{ locale: 'ru', defaultDepth: 0 }} />
              <RawTextArea text={webEmbedText} label="Исходный JSON встроенного триггера web-embed" />
              <WebEmbedTrigger value={webEmbedText} onChange={setWebEmbedText} mode="dialog" label="Диалоговый триггер" fieldProps={{ locale: 'ru', defaultDepth: 0 }} />
              <RawTextArea text={webEmbedText} label="Исходный JSON диалогового триггера web-embed" />
            </DemoCell>
            <DemoCell title={<>6. Подключаемый текст CodeMirror — <code>@mdy-json-editor/web-embed/text</code></>} preview={<ShotPreview src={shotCell6} alt="Opt-in CodeMirror text" title="Opt-in CodeMirror text" caption="Вход ./text показывает документ как код с подсветкой синтаксиса." onOpen={openShot} />}>
              <p className="panel-note"><code>CodeEditor</code> — отдельный вход; зависимости CodeMirror — необязательные peer-зависимости.</p>
              <WebEmbedCodeEditor editor={webEmbedModel} ariaLabel="Текст web-embed" />
            </DemoCell>
            <DemoCell title={<>7. Локализация — <code>locale</code> и <code>messages</code></>} preview={<ShotPreview src={shotCell7} alt="Локализация" title="Локализация" caption="locale и messages показывают пользовательские и зарегистрированные словари." onOpen={openShot} />}>
              <p className="panel-note">Выше по умолчанию используется <code>locale="ru"</code>; частичные словари передаются в <code>messages=&#123;&#123; de: ... &#125;&#125;</code>. Отсутствующие ключи берутся из русского словаря.</p>
              <WebEmbeddedJsonField value={webEmbedText} onChange={setWebEmbedText} label="Свой словарь (de)" locale="de" messages={{ de: { 'field.documentType': 'Dokumenttyp' } }} maxHeight={220} defaultDepth={0} />
              <RawTextArea text={webEmbedText} label="Исходный JSON поля со своим словарём" />
              <WebEmbeddedJsonField value={webEmbedText} onChange={setWebEmbedText} label="Зарегистрированный словарь (fr)" locale="fr" maxHeight={220} defaultDepth={0} />
              <RawTextArea text={webEmbedText} label="Исходный JSON поля с зарегистрированным словарём" />
              <p className="panel-note">Также доступны <code>registerLocale(code, dictionary)</code> из основного входа и внешний <code>I18nProvider</code> из <code>@mdy-json-editor/web-embed/dialog</code>.</p>
            </DemoCell>
            <DemoCell title={<>8. Лёгкий вход UI — <code>@mdy-json-editor/ui/embedded-json-field</code></>} preview={<ShotPreview src={shotCell8} alt="Лёгкий вход UI" title="Лёгкий вход UI" caption="Вход embedded-json-field поставляет поле без диаграммы и CodeMirror." onOpen={openShot} />}>
              <p className="panel-note">То же поле из пакета UI без диаграммы и CodeMirror. Стили из <code>@mdy-json-editor/ui/styles.css</code> уже загружены.</p>
              <UiEmbeddedJsonField value={webEmbedText} onChange={setWebEmbedText} label="Лёгкий вход UI" locale="ru" maxHeight={220} defaultDepth={0} />
              <RawTextArea text={webEmbedText} label="Исходный JSON лёгкого входа UI" />
            </DemoCell>
            <DemoCell title={<>9. Совместимость — полный вход и subpath <code>@mdy-json-editor/ui</code></>} preview={<ShotPreview src={shotCell9} alt="Совместимость" title="Совместимость" caption="Доступны полный вход @mdy-json-editor/ui и совместимые subpath." onOpen={openShot} />}>
              <p className="panel-note">Панели выше и ниже используют полный вход <code>@mdy-json-editor/ui</code>: <code>EmbeddedJsonField</code>, <code>JsonFieldDialog</code>, <code>JsonFieldTrigger</code>, <code>SchemaDiagram</code>, <code>@mdy-json-editor/ui/text</code> и <code>@mdy-json-editor/ui/styles.css</code>. <code>@mdy-json-editor/ui/dialog</code> и <code>@mdy-json-editor/ui/dialog/styles.css</code> — совместимые subpath.</p>
              <p className="panel-note">MUI-адаптеры показаны на <a href="./mui-ru.html">примере MUI</a> (<code>JsonTextField</code>, <code>JsonInputDialog</code>).</p>
            </DemoCell>
          </div>
        </DemoPanel>

        <DemoPanel title={<>
Диаграмма схемы</>} preview={<ShotPreview src={shotPanel6} alt="Диаграмма схемы" title="Диаграмма схемы" caption="Design View строит граф схемы с деревом полей, масштабом, настройками и управлением схемами." onOpen={openShot} />}>          <p className="panel-note">
            <code>&lt;SchemaDiagram editor=&#123;editor&#125; /&gt;</code> — тот же Design View, что и в настольном приложении:
            редактируйте типы, ограничения и свойства, сохраняйте снимки с помощью Specified, управляйте версиями и внешними схемами,
            настраивайте отображение через настройки и профили.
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

      <JsonFieldDialog
        open={dialogOpen}
        value={controlledText}
        onChange={setControlledText}
        onClose={() => setDialogOpen(false)}
        title="Редактировать документ"
        format="auto"
        defaultDepth={0}
        autoDark={false}
        readOnly={readOnly}
        allowTextToggle
      />
      <ShotDialog shot={shot} onClose={() => setShot(null)} />
    </div>
    </I18nProvider>
  );
}
