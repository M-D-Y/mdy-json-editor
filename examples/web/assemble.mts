// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

// Сборка демо web без Vite: esbuild бандлит каждую страницу одним чанком,
// CSS из JS-импортов попадает в соседний файл, а скрипт собирает
// самодостаточный HTML: JS и CSS инлайнятся, favicon встраивается как data-URL —
// страницы открываются с диска (file://) без сервера (Chrome блокирует ES-модули
// на file:// по CORS).
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const PAGES = [
  { template: 'templates/index-ru.html', output: 'index-ru.html', entry: 'src/main-ru.tsx' },
  { template: 'templates/mui-ru.html', output: 'mui-ru.html', entry: 'src/mui-main-ru.tsx' },
  { template: 'templates/index.html', output: 'index.html', entry: 'src/main.tsx' },
  { template: 'templates/mui.html', output: 'mui.html', entry: 'src/mui-main.tsx' },
] as const;

/** Бандлит одну страницу: JS одним чанком, CSS — рядом (динамические импорты инлайнятся). */
export function bundlePage(root: string, page: { entry: string; output: string }, outDir: string) {
  return build({
    entryPoints: [resolve(root, page.entry)],
    outfile: join(outDir, 'page.js'),
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2020',
    minify: true,
    legalComments: 'none',
    jsx: 'automatic',
    // Vite's ?raw suffix: strip it and read the file contents as a default export.
    loader: { '.png': 'dataurl', '.svg': 'dataurl' },
    plugins: [{
      name: 'raw-import',
      setup(build) {
        build.onResolve({ filter: /\?raw$/ }, args => ({ path: resolve(args.resolveDir, args.path.replace(/\?raw$/, '')), namespace: 'raw-file' }));
        build.onLoad({ filter: /.*/, namespace: 'raw-file' }, args => ({ contents: `export default ${JSON.stringify(readFileSync(args.path, 'utf8'))}`, loader: 'js' }));
      },
    }],
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'warning',
  });
}

/** Встраивает собранные JS/CSS и favicon в шаблон страницы. */
export function assemblePage(root: string, templateFile: string, outDir: string): string {
  const favicon = `<link rel="icon" type="image/x-icon" href="data:image/x-icon;base64,${readFileSync(
    join(root, 'favicon.ico'),
  ).toString('base64')}" />`;
  const styleBlock = `<style>${readFileSync(join(outDir, 'page.css'), 'utf8')}</style>`;
  const scriptBlock = `<script>${readFileSync(join(outDir, 'page.js'), 'utf8')}</script>`;
  const html = readFileSync(join(root, templateFile), 'utf8')
    .replace(/<script\s+type="module"[^>]*><\/script>/g, '');
  const headEnd = html.lastIndexOf('</head>');
  const bodyEnd = html.lastIndexOf('</body>');
  if (headEnd < 0 || bodyEnd < 0) throw new Error(`Template without head/body: ${templateFile}`);
  return (
    html.slice(0, headEnd) + styleBlock + '\n' + favicon + '\n' +
    html.slice(headEnd, bodyEnd) + scriptBlock + '\n' + html.slice(bodyEnd)
  );
}

/** Убирает CRLF и хвостовые пробелы — как в закоммиченных страницах. */
export function normalizeHtml(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '');
}

export async function buildAllPages(root: string): Promise<void> {
  const outDir = join(root, '.tmp-build');
  for (const page of PAGES) {
    console.log(`\n=== ${page.template} → examples/web/${page.output} ===`);
    await bundlePage(root, page, outDir);
    writeFileSync(join(root, page.output), normalizeHtml(assemblePage(root, page.template, outDir)), 'utf8');
  }
  console.log('\nDone: examples/web/index-ru.html, mui-ru.html (ru) and index.html, mui.html (en) are self-contained.');
}
