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
          <button type="button" ref={closeRef} className="shot-close" onClick={onClose} aria-label="Close screenshot preview">×</button>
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
      <button type="button" className="shot-preview" title="Open screenshot preview" onClick={() => onOpen({ src, alt, title })} aria-label={`Open screenshot: ${title ?? alt}`}>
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
    <I18nProvider locale="en">
    <div className="page" data-jte-theme={theme}>
      <header className="page-head">
        <h1>MDY JSON Editor — examples for WEB applications</h1>
        <p className="page-note">
          Examples of embedding <code>EmbeddedJsonField</code>, <code>JsonFieldTrigger</code>, <code>JsonFieldDialog</code>, <code>SchemaDiagram</code>, <code>CodeEditor</code> and <code>I18nProvider</code> from <code>@mdy-json-editor/web-embed</code>, <code>@mdy-json-editor/ui</code> and <code>@mdy-json-editor/core</code> in a plain web page.
        </p>
        <a className="mui-link" href="./mui.html">
          MUI example
        </a>
        <a className="mui-link" href="./index-ru.html">Русская версия</a>
      </header>

      <div className="page-toolbar" role="toolbar" aria-label="Demo settings">
        <div className="page-controls">
          <label>
            Sample{' '}
            <select value={sampleId} onChange={event => load(event.target.value as (typeof SAMPLES)[number]['id'])}>
              {SAMPLES.map(s => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input type="checkbox" checked={readOnly} onChange={event => setReadOnly(event.target.checked)} /> Read only
          </label>
          <label>
            Theme{' '}
            <select value={theme} onChange={event => setTheme(event.target.value as ThemeName)}>
              <option value="light">Light (default)</option>
              <option value="dark">Dark</option>
              <option value="brand">Own theme</option>
            </select>
          </label>
          <button
            type="button"
            ref={openButton}
            onClick={() => setDialogOpen(true)}
            title="Open the same value in a modal dialog"
          >
            Open in dialog
          </button>
        </div>
      </div>

      <main className="page-main">
        <DemoPanel title={<>
Field with a button — inline (example 1)</>} preview={<ShotPreview src={shotPanel1Open} alt="Field with a button — inline open" title="Field with a button — inline open" caption="Inline editor: the summary stays in the field and the table editor opens directly below it." onOpen={openShot} />}>          <p className="panel-note">
            <code>&lt;JsonFieldTrigger mode="inline" /&gt;</code> — the field shows the document summary; the ⋯ button
            opens the editor inline right below.
          </p>
          <JsonFieldTrigger
            mode="inline"
            value={controlledText}
            onChange={setControlledText}
            label="Document"
            readOnly={readOnly}
            fieldProps={{ defaultDepth: 0 }}
          />
          <RawTextArea text={controlledText} label="Raw JSON text for inline trigger" />
        </DemoPanel>

        <DemoPanel title={<>
Field with a button — dialog (example 2)</>} preview={<ShotPreview src={shotPanel2Open} alt="Field with a button — dialog open" title="Field with a button — dialog open" caption="The same field in dialog mode: the ⋯ button opens the table editor in a modal window." onOpen={openShot} />}>          <p className="panel-note">
            <code>&lt;JsonFieldTrigger mode="dialog" /&gt;</code> — the same field; the ⋯ button opens the editor in a
            modal dialog.
          </p>
          <JsonFieldTrigger
            mode="dialog"
            value={controlledText}
            onChange={setControlledText}
            label="Document"
            readOnly={readOnly}
            title="Edit document"
            fieldProps={{ defaultDepth: 0 }}
          />
          <RawTextArea text={controlledText} label="Raw JSON text for dialog trigger" />
        </DemoPanel>

        <DemoPanel title={<>
Controlled</>} preview={<ShotPreview src={shotPanel3} alt="Controlled field" title="Controlled field" caption="A controlled EmbeddedJsonField bound to page state; click its root arrow to see the rows." onOpen={openShot} />}>          <p className="panel-note">
            <code>&lt;EmbeddedJsonField value=&#123;text&#125; onChange=&#123;setText&#125; /&gt;</code> — {controlledKind} characters in page state.
          </p>
          <EmbeddedJsonField
            value={controlledText}
            onChange={setControlledText}
            format="auto"
            label="Document"
            readOnly={readOnly}
            maxHeight={420}
            defaultDepth={0}
          />
          <RawTextArea text={controlledText} label="Raw JSON text for controlled field" />
        </DemoPanel>

        <DemoPanel title={<>
Uncontrolled (model)</>} preview={<ShotPreview src={shotPanel4} alt="Uncontrolled (model) field" title="Uncontrolled (model) field" caption="A model-backed EmbeddedJsonField stores expansion and undo history; the second field adds a text view." onOpen={openShot} />}>          <p className="panel-note">
            <code>createEditor()</code> + <code>&lt;EmbeddedJsonField editor=&#123;editor&#125; /&gt;</code> — expansion and history live in the model.
          </p>
          <EmbeddedJsonField editor={model} format="auto" label="Document" readOnly={readOnly} maxHeight={420} defaultDepth={0} />
          <RawTextArea text={model.text} label="Raw JSON text for model field" />
          <p className="panel-note">
            Text view with JSON syntax highlighting: <code>allowTextToggle</code> + <code>textRenderer</code>.
          </p>
          <EmbeddedJsonField
            editor={model}
            format="auto"
            label="Document with text view"
            readOnly={readOnly}
            maxHeight={420}
            defaultDepth={0}
            allowTextToggle
            textRenderer={editor => <CodeEditor editor={editor} readOnly={readOnly} />}
          />
          <RawTextArea text={model.text} label="Raw JSON text for text-view field" />
        </DemoPanel>

        <DemoPanel title={<>
web-embed package — @mdy-json-editor/web-embed</>} preview={<ShotPreview src={shotPanel5} alt="web-embed package overview" title="web-embed package overview" caption="The lightweight package: controlled JSON, opt-in YAML, modal, trigger, CodeMirror text and localization." onOpen={openShot} />} wide id="web-embed-demo">          <p className="panel-note">
            Every documented connection mode of the lightweight package. <code>EmbeddedJsonField</code> is JSON-only on the main entry; YAML is enabled below with the <code>./yaml</code> import; styles are loaded from <code>@mdy-json-editor/web-embed/styles.css</code> and its light/dark presets.
          </p>
          <div className="demo-grid">
            <DemoCell title={<>1. Controlled JSON — main entry (recommended)</>} preview={<ShotPreview src={shotCell1} alt="Controlled JSON — main entry" title="Controlled JSON — main entry" caption="EmbeddedJsonField keeps the JSON text in the host page state." onOpen={openShot} />}>
              <p className="panel-note"><code>import &#123; EmbeddedJsonField &#125; from '@mdy-json-editor/web-embed'</code>. The host page owns the string.</p>
              <WebEmbeddedJsonField value={webEmbedText} onChange={setWebEmbedText} label="Web-embed JSON document" locale="en" maxHeight={280} defaultDepth={0} />
              <RawTextArea text={webEmbedText} label="Raw JSON text for main web-embed entry" />
            </DemoCell>
            <DemoCell title={<>2. Opt-in YAML — <code>@mdy-json-editor/web-embed/yaml</code></>} preview={<ShotPreview src={shotCell2} alt="Opt-in YAML" title="Opt-in YAML" caption="The ./yaml import registers YAML before the field renders." onOpen={openShot} />}>
              <p className="panel-note"><code>import '@mdy-json-editor/web-embed/yaml'</code> registers YAML before the first field render. <code>format="yaml"</code> pins the syntax.</p>
              <WebEmbeddedJsonField value={webEmbedYaml} onChange={setWebEmbedYaml} format="yaml" label="Web-embed YAML document" locale="en" maxHeight={280} defaultDepth={0} />
              <RawTextArea text={webEmbedYaml} format="yaml" label="Raw JSON text for web-embed YAML example" />
            </DemoCell>
            <DemoCell title={<>3. Model-backed mode — <code>createYamlEditor()</code></>} preview={<ShotPreview src={shotCell3} alt="Model-backed mode" title="Model-backed mode" caption="createYamlEditor() keeps expansion and undo history in the model." onOpen={openShot} />}>
              <p className="panel-note"><code>const model = createYamlEditor(...)</code>; <code>&lt;EmbeddedJsonField editor=&#123;model&#125; /&gt;</code>. Expansion and undo history live in the model.</p>
              <WebEmbeddedJsonField editor={webEmbedModel} format="auto" label="Model-backed document" locale="en" maxHeight={260} defaultDepth={0} />
              <RawTextArea text={webEmbedModel.text} label="Raw JSON text for model-backed web-embed field" />
            </DemoCell>
            <DemoCell title={<>4. Opt-in modal — <code>@mdy-json-editor/web-embed/dialog</code></>} preview={<ShotPreview src={shotCell4} alt="Opt-in modal" title="Opt-in modal" caption="The dialog entry opens the table editor in a modal window." onOpen={openShot} />}>
              <p className="panel-note"><code>JsonFieldDialog</code> opens the table editor in a modal; edits are committed by Apply or OK.</p>
              <button type="button" onClick={() => setWebEmbedDialogOpen(true)}>Open web-embed dialog</button>
              <WebEmbedDialog open={webEmbedDialogOpen} value={webEmbedText} onChange={setWebEmbedText} onClose={() => setWebEmbedDialogOpen(false)} title="Web-embed dialog" locale="en" defaultDepth={0} />
            </DemoCell>
            <DemoCell title={<>5. Opt-in trigger — inline and dialog modes</>} preview={<ShotPreview src={shotCell5} alt="Opt-in trigger" title="Opt-in trigger" caption="JsonFieldTrigger opens inline below the summary or in a dialog." onOpen={openShot} />}>
              <p className="panel-note"><code>JsonFieldTrigger mode="inline"</code> opens below the summary; <code>mode="dialog"</code> opens a modal.</p>
              <WebEmbedTrigger value={webEmbedText} onChange={setWebEmbedText} mode="inline" label="Inline trigger" fieldProps={{ locale: 'en', defaultDepth: 0 }} />
              <RawTextArea text={webEmbedText} label="Raw JSON text for inline web-embed trigger" />
              <WebEmbedTrigger value={webEmbedText} onChange={setWebEmbedText} mode="dialog" label="Dialog trigger" fieldProps={{ locale: 'en', defaultDepth: 0 }} />
              <RawTextArea text={webEmbedText} label="Raw JSON text for dialog web-embed trigger" />
            </DemoCell>
            <DemoCell title={<>6. Opt-in CodeMirror text — <code>@mdy-json-editor/web-embed/text</code></>} preview={<ShotPreview src={shotCell6} alt="Opt-in CodeMirror text" title="Opt-in CodeMirror text" caption="The ./text entry renders the document as syntax-highlighted code." onOpen={openShot} />}>
              <p className="panel-note"><code>CodeEditor</code> is a separate entry; its CodeMirror dependencies are optional peer dependencies.</p>
              <WebEmbedCodeEditor editor={webEmbedModel} ariaLabel="Web-embed text view" />
            </DemoCell>
            <DemoCell title={<>7. Localization — <code>locale</code> and <code>messages</code></>} preview={<ShotPreview src={shotCell7} alt="Localization" title="Localization" caption="Locale and messages show custom and registered dictionaries." onOpen={openShot} />}>
              <p className="panel-note"><code>locale="en"</code> is used above; partial custom dictionaries use <code>messages=&#123;&#123; de: ... &#125;&#125;</code>. Missing keys fall back to Russian.</p>
              <WebEmbeddedJsonField value={webEmbedText} onChange={setWebEmbedText} label="Custom locale" locale="de" messages={{ de: { 'field.documentType': 'Dokumenttyp' } }} maxHeight={220} defaultDepth={0} />
              <RawTextArea text={webEmbedText} label="Raw JSON text for custom locale field" />
              <WebEmbeddedJsonField value={webEmbedText} onChange={setWebEmbedText} label="Registered locale" locale="fr" maxHeight={220} defaultDepth={0} />
              <RawTextArea text={webEmbedText} label="Raw JSON text for registered locale field" />
              <p className="panel-note">Also available: <code>registerLocale(code, dictionary)</code> from the main entry and an outer <code>I18nProvider</code> from <code>@mdy-json-editor/web-embed/dialog</code>.</p>
            </DemoCell>
            <DemoCell title={<>8. Lightweight UI subpath — <code>@mdy-json-editor/ui/embedded-json-field</code></>} preview={<ShotPreview src={shotCell8} alt="Lightweight UI subpath" title="Lightweight UI subpath" caption="The embedded-json-field entry ships the field without schema diagram or CodeMirror." onOpen={openShot} />}>
              <p className="panel-note">The same field from the UI package without the schema diagram or CodeMirror. CSS comes from <code>@mdy-json-editor/ui/styles.css</code> (already loaded).</p>
              <UiEmbeddedJsonField value={webEmbedText} onChange={setWebEmbedText} label="UI lightweight entry" locale="en" maxHeight={220} defaultDepth={0} />
              <RawTextArea text={webEmbedText} label="Raw JSON text for lightweight UI entry" />
            </DemoCell>
            <DemoCell title={<>9. Compatibility — <code>@mdy-json-editor/ui</code> full entry and subpaths</>} preview={<ShotPreview src={shotCell9} alt="Compatibility" title="Compatibility" caption="Full @mdy-json-editor/ui entry and compatibility subpaths remain available." onOpen={openShot} />}>
              <p className="panel-note">The existing panels above and below use the full <code>@mdy-json-editor/ui</code> entry: <code>EmbeddedJsonField</code>, <code>JsonFieldDialog</code>, <code>JsonFieldTrigger</code>, <code>SchemaDiagram</code>, <code>@mdy-json-editor/ui/text</code> and <code>@mdy-json-editor/ui/styles.css</code>. <code>@mdy-json-editor/ui/dialog</code> and <code>@mdy-json-editor/ui/dialog/styles.css</code> are compatibility subpaths.</p>
              <p className="panel-note">MUI adapters are demonstrated on the <a href="./mui.html">MUI example</a> (<code>JsonTextField</code>, <code>JsonInputDialog</code>).</p>
            </DemoCell>
          </div>
        </DemoPanel>

        <DemoPanel title={<>
Schema diagram</>} preview={<ShotPreview src={shotPanel6} alt="Schema diagram" title="Schema diagram" caption="Design View renders the schema graph with a field tree, zoom controls, settings and schema management." onOpen={openShot} />}>          <p className="panel-note">
            <code>&lt;SchemaDiagram editor=&#123;editor&#125; /&gt;</code> — the same Design View as in the desktop app:
            edit types, constraints and properties, keep snapshots with Specified, manage versions and external schemas,
            and tune the display with settings and profiles.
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
        title="Edit document"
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
