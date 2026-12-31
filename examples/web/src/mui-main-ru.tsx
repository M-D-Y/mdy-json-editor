// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { CssBaseline, ThemeProvider, createTheme } from '@mui/material';
import '@mdy-json-editor/ui/styles.css';
import './styles.css';
import MuiPage from './MuiPage';

/** Тема приложения: светлая или тёмная; поле следует за ней через theme.vars. */
function Root() {
  const [mode, setMode] = useState<'light' | 'dark'>('light');
  const theme = useMemo(
    () =>
      createTheme({
        palette: { mode, primary: { main: mode === 'dark' ? '#8b9cff' : '#3f51b5' } },
        shape: { borderRadius: 8 },
      }),
    [mode],
  );
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <MuiPage lang="ru" mode={mode} onToggleMode={() => setMode(m => (m === 'light' ? 'dark' : 'light'))} />
    </ThemeProvider>
  );
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(<Root />);
}
