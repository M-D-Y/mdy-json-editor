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
import { PAGE_COPY, type PageLanguage } from './pageCopy';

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
function ShotDialog({ shot, onClose, copy }: { shot: { src: ShotImage; alt: string; title?: string } | null; onClose: () => void; copy: (typeof PAGE_COPY)[PageLanguage] }) {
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
          <button type="button" ref={closeRef} className="shot-close" onClick={onClose} aria-label={copy.screenshotClose}>×</button>
        </div>
        <div className="shot-dialog-body">
          <img src={shot.src} alt={shot.alt} />
        </div>
      </div>
    </div>
  );
}

/** Screenshot thumbnail + short description, visible even while its disclosure is collapsed. */
function ShotPreview({ copy, src, alt, title, caption, onOpen }: { copy: (typeof PAGE_COPY)[PageLanguage]; src: ShotImage; alt: string; title?: string; caption?: string; onOpen: (shot: { src: ShotImage; alt: string; title?: string }) => void }) {
  return (
    <div className="demo-preview-row">
      {caption && <p className="shot-caption">{caption}</p>}
      <button type="button" className="shot-preview" title={copy.screenshotOpen} onClick={() => onOpen({ src, alt, title })} aria-label={`${copy.screenshotOpen}: ${title ?? alt}`}>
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

export default function App({ lang }: { lang: PageLanguage }) {
  const copy = PAGE_COPY[lang];
  const cards = copy.cards;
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
    <I18nProvider locale={lang}>
    <div className="page" data-jte-theme={theme}>
      <header className="page-head">
        <h1>{copy.webTitle}</h1>
        <p className="page-note">{copy.webIntro}</p>
        <a className="mui-link" href={lang === 'ru' ? './mui-ru.html' : './mui.html'}>{copy.muiLink}</a>
        <a className="mui-link" href={lang === 'ru' ? './index.html' : './index-ru.html'}>{copy.otherLanguage}</a>
      </header>

      <div className="page-toolbar" role="toolbar" aria-label={copy.toolbar}>
        <div className="page-controls">
          <label>
            <span>{copy.sample}</span>{' '}
            <select value={sampleId} onChange={event => load(event.target.value as (typeof SAMPLES)[number]['id'])}>
              {SAMPLES.map(s => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input type="checkbox" checked={readOnly} onChange={event => setReadOnly(event.target.checked)} /> {copy.readOnly}
          </label>
          <label>
            <span>{copy.theme}</span>{' '}
            <select value={theme} onChange={event => setTheme(event.target.value as ThemeName)}>
              <option value="light">{copy.light}</option>
              <option value="dark">{copy.dark}</option>
            </select>
          </label>
        </div>
      </div>

      <main className="page-main">
        <DemoPanel title={<>{copy.webEmbedOverview}</>} preview={<ShotPreview copy={copy} src={shotPanel5} alt={copy.webEmbedOverview} title={copy.webEmbedOverview} caption={copy.webEmbedCaption} onOpen={openShot} />} wide id="web-embed-demo">
          <p className="panel-note">{copy.webEmbedIntro}</p>
          <div className="demo-grid">
            <DemoCell title={<>{cards.inlineTitle}</>} preview={<ShotPreview copy={copy} src={shotPanel1Open} alt={cards.inlineAlt} title={cards.inlineAlt} caption={cards.inlineCaption} onOpen={openShot} />}>
              <p className="panel-note">{cards.inlineNote}</p>
              <JsonFieldTrigger
                mode="inline"
                value={controlledText}
                onChange={setControlledText}
                label={cards.inlineField}
                readOnly={readOnly}
                fieldProps={{ defaultDepth: 0, locale: lang }}
              />
              <RawTextArea text={controlledText} label={cards.inlineRaw} />
            </DemoCell>
            <DemoCell title={<>{cards.dialogTitle}</>} preview={<ShotPreview copy={copy} src={shotPanel2Open} alt={cards.dialogAlt} title={cards.dialogAlt} caption={cards.dialogCaption} onOpen={openShot} />}>
              <p className="panel-note">{cards.dialogNote}</p>
              <JsonFieldTrigger
                mode="dialog"
                value={controlledText}
                onChange={setControlledText}
                label={cards.dialogField}
                readOnly={readOnly}
                title={cards.dialogWindow}
                fieldProps={{ defaultDepth: 0, locale: lang }}
              />
              <RawTextArea text={controlledText} label={cards.dialogRaw} />
            </DemoCell>
            <DemoCell title={<>{cards.controlledTitle}</>} preview={<ShotPreview copy={copy} src={shotPanel3} alt={cards.controlledAlt} title={cards.controlledAlt} caption={cards.controlledCaption} onOpen={openShot} />}>
              <p className="panel-note">{cards.controlledNote.replace('{n}', String(controlledKind))}</p>
              <EmbeddedJsonField
                value={controlledText}
                onChange={setControlledText}
                format="auto"
                label={cards.controlledField}
                locale={lang}
                readOnly={readOnly}
                maxHeight={420}
                defaultDepth={0}
              />
              <RawTextArea text={controlledText} label={cards.controlledRaw} />
            </DemoCell>
            <DemoCell title={<>{cards.modelTitle}</>} preview={<ShotPreview copy={copy} src={shotPanel4} alt={cards.modelAlt} title={cards.modelAlt} caption={cards.modelCaption} onOpen={openShot} />}>
              <p className="panel-note">{cards.modelNote}</p>
              <EmbeddedJsonField editor={model} format="auto" label={cards.modelField} locale={lang} readOnly={readOnly} maxHeight={420} defaultDepth={0} />
              <RawTextArea text={model.text} label={cards.modelRaw} />
              <p className="panel-note">{cards.textNote}</p>
              <EmbeddedJsonField
                editor={model}
                format="auto"
                label={cards.textField}
                locale={lang}
                readOnly={readOnly}
                maxHeight={420}
                defaultDepth={0}
                allowTextToggle
                textRenderer={editor => <CodeEditor editor={editor} readOnly={readOnly} />}
              />
              <RawTextArea text={model.text} label={cards.textRaw} />
            </DemoCell>
          </div>
          <div className="demo-grid">
            <DemoCell title={<>{cards.yamlTitle}</>} preview={<ShotPreview copy={copy} src={shotCell2} alt={cards.yamlAlt} title={cards.yamlAlt} caption={cards.yamlCaption} onOpen={openShot} />}>
              <p className="panel-note">{cards.yamlNote}</p>
              <WebEmbeddedJsonField value={webEmbedYaml} onChange={setWebEmbedYaml} format="yaml" label={cards.yamlField} locale={lang} maxHeight={280} defaultDepth={0} />
              <RawTextArea text={webEmbedYaml} format="yaml" label={cards.yamlRaw} />
            </DemoCell>
            <DemoCell title={<>{cards.codeTitle}</>} preview={<ShotPreview copy={copy} src={shotCell6} alt={cards.codeAlt} title={cards.codeAlt} caption={cards.codeCaption} onOpen={openShot} />}>
              <p className="panel-note">{cards.codeNote}</p>
              <WebEmbedCodeEditor editor={webEmbedModel} ariaLabel={cards.codeLabel} />
            </DemoCell>
            <DemoCell title={<>{cards.localeTitle}</>} preview={<ShotPreview copy={copy} src={shotCell7} alt={cards.localeAlt} title={cards.localeAlt} caption={cards.localeCaption} onOpen={openShot} />}>
              <p className="panel-note">{cards.localeNote}</p>
              <WebEmbeddedJsonField value={webEmbedText} onChange={setWebEmbedText} label={cards.customLocale} locale="de" messages={{ de: { 'field.documentType': 'Dokumenttyp' } }} maxHeight={220} defaultDepth={0} />
              <RawTextArea text={webEmbedText} label={cards.customLocaleRaw} />
              <WebEmbeddedJsonField value={webEmbedText} onChange={setWebEmbedText} label={cards.registeredLocale} locale="fr" maxHeight={220} defaultDepth={0} />
              <RawTextArea text={webEmbedText} label={cards.registeredLocaleRaw} />
            </DemoCell>
          </div>
        </DemoPanel>

        <DemoPanel title={<>{cards.diagramTitle}</>} preview={<ShotPreview copy={copy} src={shotPanel6} alt={cards.diagramAlt} title={cards.diagramAlt} caption={cards.diagramCaption} onOpen={openShot} />}>
          <p className="panel-note">
            <code>{'<SchemaDiagram editor={editor} />'}</code>{' — '}{cards.diagramNote.split(' — ').slice(1).join(' — ')}
          </p>
          <SchemaDiagram
            editor={schemaModel}
            height="640px"
            locale={lang}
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

      <ShotDialog copy={copy} shot={shot} onClose={() => setShot(null)} />
    </div>
    </I18nProvider>
  );
}
