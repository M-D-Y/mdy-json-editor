// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

// Сборка демо web: каждая страница собирается отдельно, одним чанком
// (inlineDynamicImports), с инлайном JS и CSS в HTML — чтобы файлы открывались
// с диска (file://) без сервера: Chrome блокирует ES-модули на file:// по CORS.
// Исходные шаблоны — в templates/; готовые самодостаточные русские и английские страницы пишутся
// в examples/web/index-ru.html + mui-ru.html и index.html + mui.html (английские).
import { build } from 'vite';
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname);
const tmp = resolve(root, '../../.tmp/web-build');
const PAGES = [
  { template: 'templates/index-ru.html', output: 'index-ru.html' },
  { template: 'templates/mui-ru.html', output: 'mui-ru.html' },
  { template: 'templates/index.html', output: 'index.html' },
  { template: 'templates/mui.html', output: 'mui.html' },
];

/** Находит собранный HTML в выходной папке Vite (путь зависит от входа). */
function findHtml(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      const found = findHtml(full);
      if (found) return found;
    } else if (entry.endsWith('.html')) {
      return full;
    }
  }
  return null;
}

for (const page of PAGES) {
  console.log(`\n=== ${page.template} → examples/web/${page.output} ===`);
  const outDir = resolve(tmp, page.output.replace(/\.html$/, ''));
  rmSync(outDir, { recursive: true, force: true });
  await build({
    root,
    configFile: resolve(root, 'vite.config.ts'),
    logLevel: 'warn',
    build: {
      outDir,
      emptyOutDir: true,
      rollupOptions: {
        input: resolve(root, page.template),
        output: { inlineDynamicImports: true },
      },
    },
  });
  const built = findHtml(outDir);
  if (!built) throw new Error(`Built HTML not found in ${outDir}`);
  writeFileSync(resolve(root, page.output), readFileSync(built, 'utf8'), 'utf8');
}
rmSync(tmp, { recursive: true, force: true });
console.log('\nDone: examples/web/index-ru.html, mui-ru.html (ru) and index.html, mui.html (en) are self-contained.');
