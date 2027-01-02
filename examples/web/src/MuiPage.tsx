// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Drawer from '@mui/material/Drawer';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';
import { I18nProvider, JsonFieldTrigger } from '@mdy-json-editor/ui';
import { JsonInputDialog, JsonTextField } from '@mdy-json-editor/mui';
import { petstoreYaml, testJson, testSchema } from './data/documents';
import shotMui from './assets/shot-mui.png';
import { rawDocumentPreview } from './rawText';
import { MUI_COPY, PAGE_COPY, type PageLanguage } from './pageCopy';

/** Read-only raw JSON preview under a MUI JSON TextField. */
function MuiRawTextArea({ text, label }: { text: string; label: string }) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    const area = ref.current;
    const field = area?.parentElement?.previousElementSibling;
    if (!area || !(field instanceof HTMLElement)) return;
    const matchField = () => {
      area.style.height = `${field.getBoundingClientRect().height}px`;
    };
    matchField();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(matchField) : null;
    if (observer) observer.observe(field);
    window.addEventListener('resize', matchField);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', matchField);
    };
  }, []);
  return (
    <Box className="mui-raw-textarea-wrap">
      <textarea ref={ref} className="raw-textarea mui-raw-textarea" aria-label={label} title={label} readOnly value={rawDocumentPreview(text)} spellCheck={false} rows={4} />
    </Box>
  );
}

interface MuiPageProps {
  lang: PageLanguage;
  mode: 'light' | 'dark';
  onToggleMode: () => void;
}

/** The MUI demo shared by both language builds: theme-aware fields, dialog, and drawer. */
export default function MuiPage({ lang, mode, onToggleMode }: MuiPageProps) {
  // Эталонные документы из test-data — те же, что используются в тестах.
  const [config, setConfig] = useState(testJson);
  const [schema, setSchema] = useState(testSchema);
  const [readOnly, setReadOnly] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [shotOpen, setShotOpen] = useState(false);
  const copy = MUI_COPY[lang];

  return (
    <I18nProvider locale={lang}>
    <Box className="mui-page" data-mui-theme={mode} data-jte-theme={mode}>
      <Box className="mui-shell">
      <Box className="mui-header">
        <nav aria-label={copy.nav}>
          <a href={lang === 'ru' ? './index-ru.html' : './index.html'}>{copy.back}</a>
          <a href={lang === 'ru' ? './mui.html' : './mui-ru.html'}>{copy.other}</a>
        </nav>
      </Box>
      <Typography variant="h4" component="h1" className="mui-title" gutterBottom>
        {copy.title}
      </Typography>
      <Typography variant="body1" color="text.secondary" className="mui-intro">
        <code>JsonTextField</code> {copy.introFrom} <code>@mdy-json-editor/mui</code>{copy.intro}
      </Typography>
      <Box className="mui-preview">
        <button type="button" className="shot-preview" title={copy.shot} onClick={() => setShotOpen(true)} aria-label={copy.shotLabel}>
          <img src={shotMui} alt={copy.shotAlt} loading="lazy" />
        </button>
        <span className="shot-caption">{copy.preview}</span>
      </Box>

      <Box className="mui-toolbar">
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Button variant="outlined" onClick={onToggleMode}>
          {copy.theme.replace('{mode}', mode === 'light' ? copy.light : copy.dark)}
        </Button>
        <FormControlLabel
          control={<Switch checked={readOnly} onChange={event => setReadOnly(event.target.checked)} />}
          label={copy.readOnly}
        />
        <Button variant="outlined" onClick={() => setDrawerOpen(true)}>
          {copy.drawer}
        </Button>
      </Stack>
      </Box>

      <Stack spacing={3} className="mui-fields">
        <JsonTextField
          label={copy.config}
          value={config}
          onChange={setConfig}
          onBlur={() => setError(config.trim() === '' ? copy.empty : undefined)}
          error={error}
          helperText={copy.helper}
          readOnly={readOnly}
          locale={lang}
          defaultDepth={0}
          size="small"
        />
        <MuiRawTextArea text={config} label={copy.configRaw} />
        <JsonTextField label={copy.schema} value={schema} onChange={setSchema} readOnly={readOnly} locale={lang} dialogTitle={copy.schemaEdit} defaultDepth={0} />
        <MuiRawTextArea text={schema} label={copy.schemaRaw} />
        <JsonInputDialog
          value={config}
          onChange={setConfig}
          title={copy.dialogTitle}
          buttonLabel={copy.dialogButton}
          readOnly={readOnly}
          locale={lang}
          defaultDepth={0}
        />
        <Box className="mui-field-block">
          <Typography variant="subtitle1" component="h2" className="mui-field-label">
            {copy.inline}
          </Typography>
          <JsonFieldTrigger
            mode="inline"
            value={config}
            onChange={setConfig}
            label={copy.config}
            readOnly={readOnly}
            fieldProps={{ defaultDepth: 0, locale: lang }}
          />
          <MuiRawTextArea text={config} label={copy.inlineRaw} />
        </Box>
      </Stack>
      </Box>

      <Drawer anchor="right" open={drawerOpen} onClose={() => setDrawerOpen(false)}>
        <Box className="mui-drawer-content" sx={{ width: 'min(720px, 96vw)' }}>
          <Typography variant="h6" gutterBottom>
            {copy.config}
          </Typography>
          <JsonTextField label={copy.config} value={config} onChange={setConfig} readOnly={readOnly} locale={lang} defaultDepth={0} />
          <MuiRawTextArea text={config} label={copy.drawerRaw} />
          <Box sx={{ mt: 2 }}>
            <Button onClick={() => setDrawerOpen(false)}>{copy.close}</Button>
          </Box>
        </Box>
      </Drawer>
      {shotOpen && (
        <div className="shot-backdrop" role="presentation" onMouseDown={event => event.target === event.currentTarget && setShotOpen(false)}>
          <div className="shot-dialog" role="dialog" aria-modal="true" aria-label={copy.shotDialog} style={{ maxWidth: 'min(1020px, 96vw)' }}>
            <div className="shot-dialog-head">
              <div>
                <div className="shot-dialog-title">{copy.shotTitle}</div>
                <div className="shot-dialog-note">{copy.shotNote}</div>
              </div>
              <button type="button" className="shot-close" onClick={() => setShotOpen(false)} aria-label={copy.shotClose}>×</button>
            </div>
            <div className="shot-dialog-body"><img src={shotMui} alt={copy.shotAlt} /></div>
          </div>
        </div>
      )}
      </Box>
    </I18nProvider>
  );
}
