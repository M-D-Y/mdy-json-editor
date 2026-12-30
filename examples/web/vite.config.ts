// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { inlineHtmlPlugin } from './vite-plugin-inline.mjs';

/**
 * В корне examples/web лежат собранные самодостаточные русские и английские
 * страницы index-ru.html/mui-ru.html и index.html/mui.html (английские).
 * Dev-сервер отдаёт исходные шаблоны из templates/.
 */
function devTemplates(): Plugin {
  const map: Record<string, string> = {
    '/': '/templates/index-ru.html',
    '/index.html': '/templates/index.html',
    '/mui.html': '/templates/mui.html',
    '/index-ru.html': '/templates/index-ru.html',
    '/mui-ru.html': '/templates/mui-ru.html',
  };
  return {
    name: 'dev-templates',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const [path, query] = (req.url ?? '').split('?');
        const target = map[path];
        if (target) req.url = target + (query ? `?${query}` : '');
        next();
      });
    },
  };
}

// Пример встраивания: обычная веб-страница без Electron.
// Build — см. build-examples.mjs: каждая страница собирается одним чанком с инлайном
// JS/CSS в HTML, чтобы открываться с диска (file://) без сервера.
export default defineConfig({
  base: './',
  build: { assetsInlineLimit: 100 * 1024 },
  plugins: [react(), inlineHtmlPlugin(), devTemplates()],
  server: { port: 5200, strictPort: true, host: '127.0.0.1' },
});
