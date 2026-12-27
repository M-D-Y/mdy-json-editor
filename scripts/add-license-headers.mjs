// Добавляет заголовок Apache 2.0 (SPDX) в исходные файлы пакетов.
// Запуск: node scripts/add-license-headers.mjs [--check]
//   --check — только проверить, что заголовки есть (для CI).
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const checkOnly = process.argv.includes('--check');

/** Каталоги, где лежат исходники проекта. */
const ROOTS = ['packages', 'examples', 'scripts'];

/** Расширения файлов, которым нужен заголовок. */
const EXTENSIONS = new Set(['.ts', '.tsx', '.mjs', '.js', '.css']);

/** Файлы и каталоги, которые не трогаем. */
const SKIP_DIRS = new Set(['node_modules', 'dist', 'dist-electron', 'release', 'coverage']);
const SKIP_FILES = new Set(['vite-env.d.ts']);

const MARKER = 'SPDX-License-Identifier: Apache-2.0';

const HEADER_LINES = [
  'Copyright 2026 Muratov Dmitry',
  'SPDX-License-Identifier: Apache-2.0',
  '',
  'Licensed under the Apache License, Version 2.0 (the "License");',
  'you may not use this file except in compliance with the License.',
  'You may obtain a copy of the License at',
  '',
  '    http://www.apache.org/licenses/LICENSE-2.0',
  '',
  'Unless required by applicable law or agreed to in writing, software',
  'distributed under the License is distributed on an "AS IS" BASIS,',
  'WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.',
  'See the License for the specific language governing permissions and',
  'limitations under the License.',
];

/** Заголовок в синтаксисе комментариев файла. */
function headerFor(ext) {
  if (ext === '.css') return `/*\n${HEADER_LINES.map(l => (l ? ` * ${l}` : ' *')).join('\n')}\n */\n\n`;
  // Пустые строки блока — без висячего пробела после «//».
  return `${HEADER_LINES.map(l => (l ? `// ${l}` : '//')).join('\n')}\n\n`;
}

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const file = join(dir, name);
    const stat = statSync(file);
    if (stat.isDirectory()) {
      yield* walk(file);
    } else if (EXTENSIONS.has(extname(name)) && !SKIP_FILES.has(name)) {
      yield file;
    }
  }
}

const missing = [];
let updated = 0;

for (const base of ROOTS) {
  const dir = join(root, base);
  let files;
  try {
    files = [...walk(dir)];
  } catch {
    continue;
  }
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    if (text.includes(MARKER)) continue;
    if (checkOnly) {
      missing.push(relative(root, file));
      continue;
    }
    const header = headerFor(extname(file));
    // Сохраняем перевод строки файла.
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const body = text.replace(/^\uFEFF/, '');
    writeFileSync(file, header.replace(/\n/g, eol) + body);
    updated++;
  }
}

if (checkOnly) {
  if (missing.length > 0) {
    console.error('Файлы без заголовка лицензии:');
    for (const file of missing) console.error(`  ${file}`);
    process.exit(1);
  }
  console.log('Заголовки лицензии на месте');
} else {
  console.log(`Заголовок лицензии добавлен в ${updated} файл(ов)`);
}
