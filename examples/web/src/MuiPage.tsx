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
  mode: 'light' | 'dark';
  onToggleMode: () => void;
}

/** Пример в MUI-приложении: поле как TextField, диалог в теме приложения, поле в Drawer. */
export default function MuiPage({ mode, onToggleMode }: MuiPageProps) {
  // Эталонные документы из test-data — те же, что используются в тестах.
  const [config, setConfig] = useState(testJson);
  const [schema, setSchema] = useState(testSchema);
  const [readOnly, setReadOnly] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [shotOpen, setShotOpen] = useState(false);

  return (
    <I18nProvider locale="en">
    <Box className="mui-page" data-mui-theme={mode} data-jte-theme={mode}>
      <Box className="mui-shell">
      <Box className="mui-header">
        <nav aria-label="Navigation">
          <a href="./index.html">← Web examples</a>
          <a href="./mui-ru.html">Русская версия</a>
        </nav>
      </Box>
      <Typography variant="h4" component="h1" className="mui-title" gutterBottom>
        MDY JSON Editor — MUI adapter
      </Typography>
      <Typography variant="body1" color="text.secondary" className="mui-intro">
        <code>JsonTextField</code> from <code>@mdy-json-editor/mui</code> looks like a theme TextField and opens the table editor in a dialog. The field follows the application theme.
      </Typography>
      <Box className="mui-preview">
        <button type="button" className="shot-preview" title="Open screenshot preview" onClick={() => setShotOpen(true)} aria-label="Open MUI example screenshot">
          <img src={shotMui} alt="MUI adapter: config and OpenAPI fields, inline trigger and config dialog" loading="lazy" />
        </button>
        <span className="shot-caption">The example shows MUI adapter fields, an inline trigger and a configuration dialog. Click the thumbnail to enlarge it.</span>
      </Box>

      <Box className="mui-toolbar">
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Button variant="outlined" onClick={onToggleMode}>
            Theme: {mode}
          </Button>
          <FormControlLabel
            control={<Switch checked={readOnly} onChange={event => setReadOnly(event.target.checked)} />}
            label="Read only"
          />
          <Button variant="outlined" onClick={() => setDrawerOpen(true)}>
            Edit in drawer
          </Button>
        </Stack>
      </Box>

      <Stack spacing={3} className="mui-fields">
        <JsonTextField
          label="Configuration"
          value={config}
          onChange={setConfig}
          onBlur={() => setError(config.trim() === '' ? 'The document is empty' : undefined)}
          error={error}
          helperText="YAML or JSON; the summary is read-only, Edit opens the table."
          readOnly={readOnly}
          defaultDepth={0}
          size="small"
        />
        <MuiRawTextArea text={config} label="Raw JSON text for MUI Configuration field" />
        <JsonTextField label="OpenAPI schema" value={schema} onChange={setSchema} readOnly={readOnly} dialogTitle="Edit schema" defaultDepth={0} />
        <MuiRawTextArea text={schema} label="Raw JSON text for MUI OpenAPI schema field" />
        <JsonInputDialog
          value={config}
          onChange={setConfig}
          title="Edit configuration"
          buttonLabel="Open configuration dialog"
          readOnly={readOnly}
          defaultDepth={0}
        />
        <Box className="mui-field-block">
          <Typography variant="subtitle1" component="h2" className="mui-field-label">
            Inline editor
          </Typography>
          <JsonFieldTrigger
            mode="inline"
            value={config}
            onChange={setConfig}
            label="Configuration"
            readOnly={readOnly}
            fieldProps={{ defaultDepth: 0, locale: 'en' }}
          />
          <MuiRawTextArea text={config} label="Raw JSON text for MUI inline trigger" />
        </Box>
      </Stack>
      </Box>

      <Drawer anchor="right" open={drawerOpen} onClose={() => setDrawerOpen(false)}>
        <Box className="mui-drawer-content" sx={{ width: 'min(720px, 96vw)' }}>
          <Typography variant="h6" gutterBottom>
            Configuration
          </Typography>
          <JsonTextField label="Configuration" value={config} onChange={setConfig} readOnly={readOnly} defaultDepth={0} />
          <MuiRawTextArea text={config} label="Raw JSON text for MUI drawer Configuration field" />
          <Box sx={{ mt: 2 }}>
            <Button onClick={() => setDrawerOpen(false)}>Close</Button>
          </Box>
        </Box>
      </Drawer>
      {shotOpen && (
        <div className="shot-backdrop" role="presentation" onMouseDown={event => event.target === event.currentTarget && setShotOpen(false)}>
          <div className="shot-dialog" role="dialog" aria-modal="true" aria-label="MUI example screenshot" style={{ maxWidth: 'min(1020px, 96vw)' }}>
            <div className="shot-dialog-head">
              <div>
                <div className="shot-dialog-title">MUI adapter</div>
                <div className="shot-dialog-note">Theme-aware TextField-style fields, inline trigger and configuration dialog.</div>
              </div>
              <button type="button" className="shot-close" onClick={() => setShotOpen(false)} aria-label="Close screenshot preview">×</button>
            </div>
            <div className="shot-dialog-body"><img src={shotMui} alt="MUI adapter: config and OpenAPI fields, inline trigger and config dialog" /></div>
          </div>
        </div>
      )}
      </Box>
    </I18nProvider>
  );
}
