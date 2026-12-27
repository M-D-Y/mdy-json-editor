// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

// Сборка примеров web: каждая страница собирается отдельно, одним чанком
// (inlineDynamicImports), с инлайном JS и CSS в HTML — чтобы файлы открывались
// с диска (file://) без сервера: Chrome блокирует ES-модули на file:// по CORS.
import { build } from 'vite';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname);
const PAGES = [
  { input: 'index.html', outDir: 'dist', empty: true },
  { input: 'mui.html', outDir: 'dist', empty: false },
];

for (const page of PAGES) {
  console.log(`\n=== ${page.input} → ${page.outDir} ===`);
  await build({
    root,
    configFile: resolve(root, 'vite.config.ts'),
    logLevel: 'warn',
    build: {
      outDir: resolve(root, page.outDir),
      emptyOutDir: page.empty,
      rollupOptions: {
        input: resolve(root, page.input),
        output: { inlineDynamicImports: true },
      },
    },
  });
}
console.log('\nDone: examples/web/dist/index.html and mui.html are self-contained.');
