// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { inlineHtmlPlugin } from './vite-plugin-inline.mjs';

// Пример встраивания: обычная веб-страница без Electron.
// Build — см. build-examples.mjs: каждая страница собирается одним чанком с инлайном
// JS/CSS в HTML, чтобы открываться с диска (file://) без сервера.
export default defineConfig({
  base: './',
  plugins: [react(), inlineHtmlPlugin()],
  server: { port: 5200, strictPort: true, host: '127.0.0.1' },
});
