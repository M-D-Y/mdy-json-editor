// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import { useMemo, useRef, useState } from 'react';
import { createEditor } from '@mdy-json-editor/core';
import { JsonField, JsonFieldDialog } from '@mdy-json-editor/ui';
import { configYaml, petstoreJson, petstoreYaml, usersJson } from './data/documents';

const SAMPLES = [
  { id: 'config', label: 'Config (YAML)', text: configYaml },
  { id: 'petstore-yaml', label: 'Petstore (YAML)', text: petstoreYaml },
  { id: 'petstore-json', label: 'Petstore (JSON)', text: petstoreJson },
  { id: 'users', label: 'Users (JSON)', text: usersJson },
] as const;

/** Тема поля: светлая по умолчанию, тёмная или своя (data-jte-theme="brand"). */
type ThemeName = 'light' | 'dark' | 'brand';

export default function App() {
  const [sampleId, setSampleId] = useState<(typeof SAMPLES)[number]['id']>('config');
  const sample = SAMPLES.find(s => s.id === sampleId) ?? SAMPLES[0];

  // Управляемое поле: текст хранится в состоянии страницы.
  const [controlledText, setControlledText] = useState<string>(sample.text);
  // Неуправляемое поле: модель создаётся один раз, текст живёт в ней.
  const [model] = useState(() => createEditor({ text: sample.text }));
  const [readOnly, setReadOnly] = useState(false);
  const [theme, setTheme] = useState<ThemeName>('light');
  const [dialogOpen, setDialogOpen] = useState(false);
  const openButton = useRef<HTMLButtonElement | null>(null);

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
        <h1>JSON Table Editor — web embedding</h1>
        <p className="page-note">
          The same <code>JsonField</code> from <code>@mdy-json-editor/ui</code>, embedded in a plain web page: no Electron, no MUI.
          {' '}
          <a href="/mui.html">MUI example →</a>
        </p>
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
