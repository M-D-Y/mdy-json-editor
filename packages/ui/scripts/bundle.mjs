// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

// Сборка пакета в ESM-бандл + проверка, что в основной бандл не попали
// CodeMirror (он живёт в entry ./text) и модули Node/Electron.
// Запуск: node scripts/bundle.mjs (из папки пакета).
import { build } from 'esbuild';
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url)) + '/..';
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const name = pkg.name;

const external = [
  ...Object.keys(pkg.dependencies ?? {}).filter(dep => dep !== '@mdy-json-editor/core'),
  ...Object.keys(pkg.peerDependencies ?? {}),
  ...Object.keys(pkg.devDependencies ?? {}).filter(dep => dep.startsWith('@codemirror/') || dep === 'codemirror' || dep === '@lezer/highlight'),
];

/** Собирает один entry и возвращает размер и содержимое. */
async function bundle(entry, outfile) {
  await build({
    entryPoints: [join(root, entry)],
    outfile: join(root, outfile),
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
  return readFileSync(join(root, outfile), 'utf8');
}

const FORBIDDEN = [
  { pattern: /codemirror|@lezer\//i, why: 'CodeMirror должен грузиться только из entry ./text' },
  { pattern: /from\s*["'](?:node:)?(?:fs|path|os|child_process|electron)["']/, why: 'модули Node/Electron не должны попадать в браузерную сборку' },
  { pattern: /require\(\s*["']electron["']\s*\)/, why: 'Electron не должен попадать в браузерную сборку' },
];

const main = await bundle('src/index.ts', 'dist/index.js');
const mainKb = (Buffer.byteLength(main) / 1024).toFixed(1);
for (const { pattern, why } of FORBIDDEN) {
  if (pattern.test(main)) {
    console.error(`\n✗ ${name}: основной бандл содержит запрещённое — ${why}`);
    process.exit(1);
  }
}
console.log(`${name}: dist/index.js — ${mainKb} kB (без CodeMirror и Node/Electron)`);

if (existsSync(join(root, 'src/text/index.ts'))) {
  const text = await bundle('src/text/index.ts', 'dist/text/index.js');
  const textKb = (Buffer.byteLength(text) / 1024).toFixed(1);
  console.log(`${name}: dist/text/index.js — ${textKb} kB (CodeMirror, ленивый entry)`);
}

// Стили отдаются как есть: основной файл и пресеты тем.
if (existsSync(join(root, 'src/styles.css'))) {
  mkdirSync(join(root, 'dist/styles'), { recursive: true });
  copyFileSync(join(root, 'src/styles.css'), join(root, 'dist/styles.css'));
  console.log(`${name}: dist/styles.css`);
}
for (const preset of ['light.css', 'dark.css']) {
  const source = join(root, 'src/styles', preset);
  if (!existsSync(source)) continue;
  mkdirSync(join(root, 'dist/styles'), { recursive: true });
  copyFileSync(source, join(root, 'dist/styles', preset));
  console.log(`${name}: dist/styles/${preset}`);
}

// Заглушка-манифест для проверки размера в тестах.
writeFileSync(join(root, 'dist/bundle-size.json'), JSON.stringify({ main: Buffer.byteLength(main) }, null, 2));
