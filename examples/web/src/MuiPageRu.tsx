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
    <I18nProvider locale="ru">
    <Box className="mui-page" data-mui-theme={mode} data-jte-theme={mode}>
      <Box className="mui-shell">
      <Box className="mui-header">
        <nav aria-label="Навигация">
          <a href="./index-ru.html">← Web-примеры</a>
          <a href="./mui.html">English</a>
        </nav>
      </Box>
      <Typography variant="h4" component="h1" className="mui-title" gutterBottom>
        MDY JSON Editor — адаптер MUI
      </Typography>
      <Typography variant="body1" color="text.secondary" className="mui-intro">
        <code>JsonTextField</code> из <code>@mdy-json-editor/mui</code>: выглядит как тематическое TextField и открывает
        таблицу в диалоге. Поле следует теме приложения.
      </Typography>
      <Box className="mui-preview">
        <button type="button" className="shot-preview" title="Открыть скриншот" onClick={() => setShotOpen(true)} aria-label="Открыть скриншот примера MUI">
          <img src={shotMui} alt="Адаптер MUI: поля Config и OpenAPI, встроенный триггер и диалог Config" loading="lazy" />
        </button>
        <span className="shot-caption">В примере показаны поля адаптера MUI, встроенный триггер и диалог конфигурации. Нажмите на миниатюру, чтобы открыть её крупнее.</span>
      </Box>

      <Box className="mui-toolbar">
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Button variant="outlined" onClick={onToggleMode}>
          Тема: {mode === 'light' ? 'светлая' : 'тёмная'}
        </Button>
        <FormControlLabel
          control={<Switch checked={readOnly} onChange={event => setReadOnly(event.target.checked)} />}
          label="Только чтение"
        />
        <Button variant="outlined" onClick={() => setDrawerOpen(true)}>
          Открыть в панели
        </Button>
      </Stack>
      </Box>

      <Stack spacing={3} className="mui-fields">
        <JsonTextField
          label="Конфигурация"
          value={config}
          onChange={setConfig}
          onBlur={() => setError(config.trim() === '' ? 'Документ пуст' : undefined)}
          error={error}
          helperText="YAML или JSON; сводка только для чтения, «Редактировать» открывает таблицу."
          readOnly={readOnly}
          defaultDepth={0}
          size="small"
        />
        <MuiRawTextArea text={config} label="Исходный JSON поля Config (MUI)" />
        <JsonTextField label="Схема OpenAPI" value={schema} onChange={setSchema} readOnly={readOnly} dialogTitle="Редактировать схему" defaultDepth={0} />
        <MuiRawTextArea text={schema} label="Исходный JSON поля схемы OpenAPI (MUI)" />
        <JsonInputDialog
          value={config}
          onChange={setConfig}
          title="Редактировать конфигурацию"
          buttonLabel="Открыть диалог конфигурации"
          readOnly={readOnly}
          defaultDepth={0}
        />
        <Box className="mui-field-block">
          <Typography variant="subtitle1" component="h2" className="mui-field-label">
            Встроенный редактор
          </Typography>
          <JsonFieldTrigger
            mode="inline"
            value={config}
            onChange={setConfig}
            label="Конфигурация"
            readOnly={readOnly}
            fieldProps={{ defaultDepth: 0, locale: 'ru' }}
          />
          <MuiRawTextArea text={config} label="Исходный JSON встроенного триггера (MUI)" />
        </Box>
      </Stack>
      </Box>

      <Drawer anchor="right" open={drawerOpen} onClose={() => setDrawerOpen(false)}>
        <Box className="mui-drawer-content" sx={{ width: 'min(720px, 96vw)' }}>
          <Typography variant="h6" gutterBottom>
            Конфигурация
          </Typography>
          <JsonTextField label="Конфигурация" value={config} onChange={setConfig} readOnly={readOnly} defaultDepth={0} />
          <MuiRawTextArea text={config} label="Исходный JSON поля Config в панели (MUI)" />
          <Box sx={{ mt: 2 }}>
            <Button onClick={() => setDrawerOpen(false)}>Закрыть</Button>
          </Box>
        </Box>
      </Drawer>
      {shotOpen && (
        <div className="shot-backdrop" role="presentation" onMouseDown={event => event.target === event.currentTarget && setShotOpen(false)}>
          <div className="shot-dialog" role="dialog" aria-modal="true" aria-label="Скриншот примера MUI" style={{ maxWidth: 'min(1020px, 96vw)' }}>
            <div className="shot-dialog-head">
              <div>
                <div className="shot-dialog-title">Адаптер MUI</div>
                <div className="shot-dialog-note">Тематические поля в стиле TextField, встроенный триггер и диалог конфигурации.</div>
              </div>
              <button type="button" className="shot-close" onClick={() => setShotOpen(false)} aria-label="Закрыть скриншот">×</button>
            </div>
            <div className="shot-dialog-body"><img src={shotMui} alt="Адаптер MUI: поля Config и OpenAPI, встроенный триггер и диалог Config" /></div>
          </div>
        </div>
      )}
      </Box>
    </I18nProvider>
  );
}
