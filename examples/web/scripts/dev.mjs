// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

// Dev-режим веб-демо без Vite: esbuild watch пересобирает страницы,
// а статический HTTP-сервер отдаёт готовые самодостаточные HTML с disk-каталога.
// Пересборка не перезагружает браузер автоматически — обновите страницу вручную.
import { context } from 'esbuild';
import http from 'node:http';
import { createReadStream, existsSync, statSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGES, bundlePage, assemblePage, normalizeHtml } from '../assemble.mts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, '.tmp-build');
const port = 5200;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ico': 'image/x-icon' };

const server = http.createServer((request, response) => {
  const url = decodeURIComponent((request.url ?? '/').split('?')[0]);
  const file = join(root, url === '/' ? 'index-ru.html' : url.replace(/^\//, ''));
  if (!existsSync(file) || !statSync(file).isFile()) {
    response.writeHead(404).end('Not found');
    return;
  }
  response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(response);
});

await new Promise(resolveListen => server.listen(port, '127.0.0.1', resolveListen));
console.log(`Web demo on http://127.0.0.1:${port}/ (index-ru.html), /index.html, /mui-ru.html, /mui.html`);

rmSync(outDir, { recursive: true, force: true });
for (const page of PAGES) {
  const pageOut = join(outDir, page.output.replace(/\.html$/, ''));
  const esbuild = await context({
    entryPoints: [join(root, page.entry)],
    outfile: join(pageOut, 'page.js'),
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2020',
    jsx: 'automatic',
    loader: { '.png': 'dataurl', '.svg': 'dataurl' },
    define: { 'process.env.NODE_ENV': '"development"' },
    logLevel: 'silent',
    plugins: [{
      name: 'write-page',
      setup(build) {
        build.onEnd(async result => {
          if (result.errors.length) return;
          const html = normalizeHtml(assemblePage(root, page.template, pageOut));
          writeFileSync(join(root, page.output), html, 'utf8');
          console.log(`rebuilt examples/web/${page.output}`);
        });
      },
    }],
  });
  await esbuild.watch();
}
