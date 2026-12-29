// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { useMemo, useRef, useState } from 'react';
import {
  DEFAULT_SCHEMA_DISPLAY,
  createEditor,
  normalizeDisplaySettings,
  type SchemaDisplaySettings,
} from '@mdy-json-editor/core';
import { JsonField, JsonFieldDialog, JsonFieldTrigger, SchemaDiagram } from '@mdy-json-editor/ui';
import { CodeEditor } from '@mdy-json-editor/ui/text';
import { configYaml, petstoreJson, petstoreYaml, testJson, testSchema, usersJson } from './data/documents';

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

export default function App() {
  const [sampleId, setSampleId] = useState<(typeof SAMPLES)[number]['id']>('test-json');
  const sample = SAMPLES.find(s => s.id === sampleId) ?? SAMPLES[0];

  // Управляемое поле: текст хранится в состоянии страницы.
  const [controlledText, setControlledText] = useState<string>(sample.text);
  // Неуправляемое поле: модель создаётся один раз, текст живёт в ней.
  const [model] = useState(() => createEditor({ text: sample.text }));
  // Схема для диаграммы — эталонная test-SCHEMA.json из test-data.
  const [schemaModel] = useState(() => createEditor({ text: testSchema }));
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
        <section className="panel">
          <h2 className="panel-title">Field with a button — inline (example 1)</h2>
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
          />
        </section>

        <section className="panel">
          <h2 className="panel-title">Field with a button — dialog (example 2)</h2>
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
          />
        </section>

        <section className="panel">
          <h2 className="panel-title">Controlled</h2>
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
          />
        </section>

        <section className="panel">
          <h2 className="panel-title">Uncontrolled (model)</h2>
          <p className="panel-note">
            <code>createEditor()</code> + <code>&lt;JsonField editor=&#123;editor&#125; /&gt;</code> — expansion and history live in the model.
          </p>
          <JsonField editor={model} format="auto" label="Document" readOnly={readOnly} maxHeight={420} />
          <p className="panel-note">
            Text view with JSON syntax highlighting: <code>allowTextToggle</code> + <code>textRenderer</code>.
          </p>
          <JsonField
            editor={model}
            format="auto"
            label="Document with text view"
            readOnly={readOnly}
            maxHeight={420}
            allowTextToggle
            textRenderer={editor => <CodeEditor editor={editor} readOnly={readOnly} />}
          />
        </section>

        <section className="panel">
          <h2 className="panel-title">Schema diagram</h2>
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
        </section>
      </main>

      <JsonFieldDialog
        open={dialogOpen}
        value={controlledText}
        onChange={setControlledText}
        onClose={() => setDialogOpen(false)}
        title="Edit document"
        format="auto"
        autoDark={false}
        readOnly={readOnly}
        allowTextToggle
      />
    </div>
  );
}
