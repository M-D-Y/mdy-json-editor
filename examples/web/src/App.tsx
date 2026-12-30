// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { useMemo, useRef, useState, type ReactNode } from 'react';
import {
  DEFAULT_SCHEMA_DISPLAY,
  createEditor,
  normalizeDisplaySettings,
  type SchemaDisplaySettings,
} from '@mdy-json-editor/core';
import { JsonField, JsonFieldDialog, JsonFieldTrigger, SchemaDiagram } from '@mdy-json-editor/ui';
import { JsonField as EmbeddedJsonField } from '@mdy-json-editor/ui/embedded-json-field';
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

/** Native, accessible disclosure: content starts collapsed and keeps component state while open. */
function DemoPanel({ title, note, wide = false, id, children }: { title: ReactNode; note?: ReactNode; wide?: boolean; id?: string; children: ReactNode }) {
  return (
    <details className={`panel demo-details${wide ? ' panel-wide' : ''}`} id={id}>
      <summary className="panel-summary">{title}</summary>
      {note && <p className="panel-note panel-note-inline">{note}</p>}
      <div className="panel-body">{children}</div>
    </details>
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

  return (
    <div className="page" data-jte-theme={theme}>
      <header className="page-head">
        <h1>MDY JSON Editor — web embedding</h1>
        <p className="page-note">
          The same <code>JsonField</code> from <code>@mdy-json-editor/ui</code>, embedded in a plain web page: no Electron, no MUI.
        </p>
        <a className="mui-link" href="./mui.html">
          MUI example <span aria-hidden="true">→</span>
        </a>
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
      </header>

      <main className="page-main">
        <DemoPanel title={<>Field with a button — inline (example 1)</>}>
          <p className="panel-note">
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
        </DemoPanel>

        <DemoPanel title={<>Field with a button — dialog (example 2)</>}>
          <p className="panel-note">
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
        </DemoPanel>

        <DemoPanel title={<>Controlled</>}>
          <p className="panel-note">
            <code>&lt;JsonField value=&#123;text&#125; onChange=&#123;setText&#125; /&gt;</code> — {controlledKind} characters in page state.
          </p>
          <JsonField
            value={controlledText}
            onChange={setControlledText}
            format="auto"
            label="Document"
            readOnly={readOnly}
            maxHeight={420}
            defaultDepth={0}
          />
        </DemoPanel>

        <DemoPanel title={<>Uncontrolled (model)</>}>
          <p className="panel-note">
            <code>createEditor()</code> + <code>&lt;JsonField editor=&#123;editor&#125; /&gt;</code> — expansion and history live in the model.
          </p>
          <JsonField editor={model} format="auto" label="Document" readOnly={readOnly} maxHeight={420} defaultDepth={0} />
          <p className="panel-note">
            Text view with JSON syntax highlighting: <code>allowTextToggle</code> + <code>textRenderer</code>.
          </p>
          <JsonField
            editor={model}
            format="auto"
            label="Document with text view"
            readOnly={readOnly}
            maxHeight={420}
            defaultDepth={0}
            allowTextToggle
            textRenderer={editor => <CodeEditor editor={editor} readOnly={readOnly} />}
          />
        </DemoPanel>

        <DemoPanel title={<>web-embed package — @mdy-json-editor/web-embed</>} wide id="web-embed-demo">
          <p className="panel-note">
            Every documented connection mode of the lightweight package. <code>EmbeddedJsonField</code> is JSON-only on the main entry; YAML is enabled below with the <code>./yaml</code> import; styles are loaded from <code>@mdy-json-editor/web-embed/styles.css</code> and its light/dark presets.
          </p>
          <div className="demo-grid">
            <details className="demo-cell">
              <summary className="demo-subtitle">1. Controlled JSON — main entry (recommended)</summary>
              <div className="demo-cell-body">
              <p className="panel-note"><code>import &#123; EmbeddedJsonField &#125; from '@mdy-json-editor/web-embed'</code>. The host page owns the string.</p>
              <WebEmbeddedJsonField value={webEmbedText} onChange={setWebEmbedText} label="Web-embed JSON document" locale="en" maxHeight={280} defaultDepth={0} />
              </div>
            </details>
            <details className="demo-cell">
              <summary className="demo-subtitle">2. Opt-in YAML — <code>@mdy-json-editor/web-embed/yaml</code></summary>
              <div className="demo-cell-body">
              <p className="panel-note"><code>import '@mdy-json-editor/web-embed/yaml'</code> registers YAML before the first field render. <code>format="yaml"</code> pins the syntax.</p>
              <WebEmbeddedJsonField value={webEmbedYaml} onChange={setWebEmbedYaml} format="yaml" label="Web-embed YAML document" locale="en" maxHeight={280} defaultDepth={0} />
              </div>
            </details>
            <details className="demo-cell">
              <summary className="demo-subtitle">3. Model-backed mode — <code>createYamlEditor()</code></summary>
              <div className="demo-cell-body">
              <p className="panel-note"><code>const model = createYamlEditor(...)</code>; <code>&lt;EmbeddedJsonField editor=&#123;model&#125; /&gt;</code>. Expansion and undo history live in the model.</p>
              <WebEmbeddedJsonField editor={webEmbedModel} format="auto" label="Model-backed document" locale="en" maxHeight={260} defaultDepth={0} />
              </div>
            </details>
            <details className="demo-cell">
              <summary className="demo-subtitle">4. Opt-in modal — <code>@mdy-json-editor/web-embed/dialog</code></summary>
              <div className="demo-cell-body">
              <p className="panel-note"><code>JsonFieldDialog</code> opens the table editor in a modal; edits are committed by Apply or OK.</p>
              <button type="button" onClick={() => setWebEmbedDialogOpen(true)}>Open web-embed dialog</button>
              <WebEmbedDialog open={webEmbedDialogOpen} value={webEmbedText} onChange={setWebEmbedText} onClose={() => setWebEmbedDialogOpen(false)} title="Web-embed dialog" locale="en" defaultDepth={0} />
              </div>
            </details>
            <details className="demo-cell">
              <summary className="demo-subtitle">5. Opt-in trigger — inline and dialog modes</summary>
              <div className="demo-cell-body">
              <p className="panel-note"><code>JsonFieldTrigger mode="inline"</code> opens below the summary; <code>mode="dialog"</code> opens a modal.</p>
              <WebEmbedTrigger value={webEmbedText} onChange={setWebEmbedText} mode="inline" label="Inline trigger" fieldProps={{ locale: 'en', defaultDepth: 0 }} />
              <WebEmbedTrigger value={webEmbedText} onChange={setWebEmbedText} mode="dialog" label="Dialog trigger" fieldProps={{ locale: 'en', defaultDepth: 0 }} />
              </div>
            </details>
            <details className="demo-cell">
              <summary className="demo-subtitle">6. Opt-in CodeMirror text — <code>@mdy-json-editor/web-embed/text</code></summary>
              <div className="demo-cell-body">
              <p className="panel-note"><code>CodeEditor</code> is a separate entry; its CodeMirror dependencies are optional peer dependencies.</p>
              <WebEmbedCodeEditor editor={webEmbedModel} ariaLabel="Web-embed text view" />
              </div>
            </details>
            <details className="demo-cell">
              <summary className="demo-subtitle">7. Localization — <code>locale</code> and <code>messages</code></summary>
              <div className="demo-cell-body">
              <p className="panel-note"><code>locale="en"</code> is used above; partial custom dictionaries use <code>messages=&#123;&#123; de: ... &#125;&#125;</code>. Missing keys fall back to Russian.</p>
              <WebEmbeddedJsonField value={webEmbedText} onChange={setWebEmbedText} label="Custom locale" locale="de" messages={{ de: { 'field.documentType': 'Dokumenttyp' } }} maxHeight={220} defaultDepth={0} />
              <WebEmbeddedJsonField value={webEmbedText} onChange={setWebEmbedText} label="Registered locale" locale="fr" maxHeight={220} defaultDepth={0} />
              <p className="panel-note">Also available: <code>registerLocale(code, dictionary)</code> from the main entry and an outer <code>I18nProvider</code> from <code>@mdy-json-editor/web-embed/dialog</code>.</p>
              </div>
            </details>
            <details className="demo-cell">
              <summary className="demo-subtitle">8. Lightweight UI subpath — <code>@mdy-json-editor/ui/embedded-json-field</code></summary>
              <div className="demo-cell-body">
              <p className="panel-note">The same field from the UI package without the schema diagram or CodeMirror. CSS comes from <code>@mdy-json-editor/ui/styles.css</code> (already loaded).</p>
              <EmbeddedJsonField value={webEmbedText} onChange={setWebEmbedText} label="UI lightweight entry" locale="en" maxHeight={220} defaultDepth={0} />
              </div>
            </details>
            <details className="demo-cell">
              <summary className="demo-subtitle">9. Compatibility — <code>@mdy-json-editor/ui</code> full entry and subpaths</summary>
              <div className="demo-cell-body">
              <p className="panel-note">The existing panels above and below use the full <code>@mdy-json-editor/ui</code> entry: <code>JsonField</code>, <code>JsonFieldDialog</code>, <code>JsonFieldTrigger</code>, <code>SchemaDiagram</code>, <code>@mdy-json-editor/ui/text</code> and <code>@mdy-json-editor/ui/styles.css</code>. <code>@mdy-json-editor/ui/dialog</code> and <code>@mdy-json-editor/ui/dialog/styles.css</code> are compatibility subpaths.</p>
              <p className="panel-note">MUI adapters are demonstrated on the <a href="./mui.html">MUI example</a> (<code>JsonTextField</code>, <code>JsonInputDialog</code>).</p>
              </div>
            </details>
          </div>
        </DemoPanel>

        <DemoPanel title={<>Schema diagram</>}>
          <p className="panel-note">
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
    </div>
  );
}
