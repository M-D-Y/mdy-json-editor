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
    <Box sx={{ p: 3, maxWidth: 900 }}>
      <Typography variant="h5" gutterBottom>
        MDY JSON Editor — MUI adapter
      </Typography>
      <a href="./index-en.html" style={{ fontSize: 13 }}>Web examples (English)</a> · <a href="./mui.html" style={{ fontSize: 13 }}>Русская версия</a>
      <Typography variant="body2" color="text.secondary" gutterBottom>
        <code>JsonTextField</code> from <code>@mdy-json-editor/mui</code>: looks like a theme TextField and opens the
        table editor in a dialog. The field follows the application theme.
      </Typography>
      <Typography variant="body2" color="text.secondary" gutterBottom>
        <button type="button" className="shot-preview" title="Open screenshot preview" onClick={() => setShotOpen(true)} aria-label="Open MUI example screenshot">
          <img src={shotMui} alt="MUI adapter: config and OpenAPI fields, inline trigger and config dialog" loading="lazy" />
        </button>
        <span className="shot-caption" style={{ display: 'block', marginTop: 6 }}>MUI adapter fields, inline trigger and config dialog.</span>
      </Typography>

      <Stack direction="row" spacing={2} sx={{ my: 2, alignItems: 'center' }}>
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

      <Stack spacing={3}>
        <JsonTextField
          label="Config"
          value={config}
          onChange={setConfig}
          onBlur={() => setError(config.trim() === '' ? 'The document is empty' : undefined)}
          error={error}
          helperText="YAML or JSON; the summary is read-only, Edit opens the table."
          readOnly={readOnly}
          defaultDepth={0}
          size="small"
        />
        <MuiRawTextArea text={config} label="Raw JSON text for MUI Config field" />
        <JsonTextField label="OpenAPI schema" value={schema} onChange={setSchema} readOnly={readOnly} dialogTitle="Edit schema" defaultDepth={0} />
        <MuiRawTextArea text={schema} label="Raw JSON text for MUI OpenAPI schema field" />
        <JsonInputDialog
          value={config}
          onChange={setConfig}
          title="Edit config"
          buttonLabel="Open config dialog"
          readOnly={readOnly}
          defaultDepth={0}
        />
        <Box>
          <Typography variant="subtitle2" gutterBottom>
            Field with a button — inline (example 1)
          </Typography>
          <JsonFieldTrigger
            mode="inline"
            value={config}
            onChange={setConfig}
            label="Config"
            readOnly={readOnly}
            fieldProps={{ defaultDepth: 0 }}
          />
          <MuiRawTextArea text={config} label="Raw JSON text for MUI inline trigger" />
        </Box>
      </Stack>

      <Drawer anchor="right" open={drawerOpen} onClose={() => setDrawerOpen(false)}>
        <Box sx={{ width: 'min(720px, 96vw)', p: 2 }}>
          <Typography variant="h6" gutterBottom>
            Config
          </Typography>
          <JsonTextField label="Config" value={config} onChange={setConfig} readOnly={readOnly} defaultDepth={0} />
          <MuiRawTextArea text={config} label="Raw JSON text for MUI drawer Config field" />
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
                <div className="shot-dialog-note">Theme-aware TextField-style fields, inline trigger and config dialog.</div>
              </div>
              <button type="button" className="shot-close" onClick={() => setShotOpen(false)} aria-label="Close screenshot preview">×</button>
            </div>
            <div className="shot-dialog-body"><img src={shotMui} alt="MUI adapter: config and OpenAPI fields, inline trigger and config dialog" style={{ width: 'auto' }} /></div>
          </div>
        </div>
      )}
    </Box>
    </I18nProvider>
  );
}
