// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

// Сборка настольного приложения без Vite: esbuild собирает renderer (iife),
// главный процесс и preload (cjs, electron — external), затем генерирует
// dist/index.html, который Electron открывает через loadFile.
import { build } from 'esbuild';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Чистим прошлые артефакты (в том числе устаревшие файлы тестов).
rmSync(join(root, 'dist'), { recursive: true, force: true });
rmSync(join(root, 'dist-electron'), { recursive: true, force: true });

// Renderer: один чанк (lazy import @mdy-json-editor/ui/text инлайнится), CSS — рядом.
await build({
  entryPoints: [join(root, 'src/main.tsx')],
  outfile: join(root, 'dist/index.js'),
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2020',
  minify: true,
  legalComments: 'none',
  jsx: 'automatic',
  loader: { '.png': 'dataurl', '.svg': 'dataurl' },
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'warning',
});

const html = readFileSync(join(root, 'index.html'), 'utf8')
  .replace(/<script\s+type="module"[^>]*><\/script>/g, '');
const headEnd = html.lastIndexOf('</head>');
const bodyEnd = html.lastIndexOf('</body>');
if (headEnd < 0 || bodyEnd < 0) throw new Error('index.html without head/body');
const outHtml =
  html.slice(0, headEnd) + '<link rel="stylesheet" href="./index.css" />\n' +
  html.slice(headEnd, bodyEnd) + '<script src="./index.js"></script>\n' + html.slice(bodyEnd);
writeFileSync(join(root, 'dist/index.html'), outHtml.replace(/\r\n/g, '\n'), 'utf8');

// Главный процесс и preload: CommonJS для Electron, electron и node:* остаются внешними.
for (const entry of ['electron/main.ts', 'electron/preload.ts']) {
  await build({
    entryPoints: [join(root, entry)],
    outfile: join(root, 'dist-electron', entry.replace('electron/', '').replace(/\.ts$/, '.js')),
    bundle: true,
    format: 'cjs',
    platform: 'node',
    target: 'node20',
    external: ['electron'],
    legalComments: 'none',
    logLevel: 'warning',
  });
}

console.log('app: dist/index.html, dist/index.js/css and dist-electron/main.js, preload.js are built');
