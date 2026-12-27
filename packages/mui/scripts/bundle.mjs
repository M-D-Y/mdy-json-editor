// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// Сборка пакета mui в ESM-бандл. MUI и Emotion остаются внешними (peerDependencies).
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url)) + '/..';
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const external = [
  // Пакеты репозитория тоже внешние: приложение ставит их само, дублировать код незачем.
  ...Object.keys(pkg.dependencies ?? {}),
  ...Object.keys(pkg.peerDependencies ?? {}),
];

await build({
  entryPoints: [join(root, 'src/index.ts')],
  outfile: join(root, 'dist/index.js'),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2020',
  sourcemap: true,
  external,
  jsx: 'automatic',
  legalComments: 'none',
  logLevel: 'warning',
});

const out = readFileSync(join(root, 'dist/index.js'), 'utf8');
// Проверка: MUI и Emotion должны остаться внешними импортами, а не попасть в бандл.
const bundled = /(?:^|\n)\s*(?:var|const|function|class)\s+\w+\s*=?\s*(?:function\s*)?\(?(?:props|theme|options|styles)\)?/.test(out) && out.includes('createTheme');
if (bundled) {
  console.error('✗ @mdy-json-editor/mui: MUI попал в бандл вместо внешней зависимости');
  process.exit(1);
}
console.log(`@mdy-json-editor/mui: dist/index.js — ${(Buffer.byteLength(out) / 1024).toFixed(1)} kB (MUI внешний)`);
