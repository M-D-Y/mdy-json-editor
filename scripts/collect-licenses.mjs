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

// Сбор лицензий сторонних зависимостей в THIRD_PARTY_LICENSES.
//
// Обходит production-зависимости пакетов репозитория (core, ui, mui, app, web),
// читает файлы LICENSE/NOTICE/COPYING из node_modules и группирует полные тексты
// по лицензии (MIT — один блок, ISC — один блок), а не по пакету.
//
// Запуск: node scripts/collect-licenses.mjs [--check]
//   --check — не перезаписывать файл, а сравнить с текущим (для CI).
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outFile = join(root, 'THIRD_PARTY_LICENSES');
const checkOnly = process.argv.includes('--check');

/** Пакеты, чьи production-зависимости входят в распространяемую библиотеку. */
const PACKAGES = ['packages/core', 'packages/ui', 'packages/mui', 'packages/app', 'examples/web'];

/** Лицензии, допустимые для зависимостей проекта. */
const ALLOWED = new Set([
  'MIT',
  'ISC',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'BlueOak-1.0.0',
  'Python-2.0',
  'CC0-1.0',
  'CC-BY-4.0',
  'WTFPL',
  '0BSD',
  'Unlicense',
]);

const LICENSE_FILE = /^(licen[sc]e|copying|notice)(\.|$)/i;

/** Читает package.json пакета; null, если файла нет. */
function readPackageJson(dir) {
  const file = join(dir, 'package.json');
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/** Путь пакета в node_modules с учётом вложенности (npm поднимает зависимости наверх). */
function resolvePackage(name, fromDir) {
  let dir = fromDir;
  for (;;) {
    const candidate = join(dir, 'node_modules', name);
    if (existsSync(join(candidate, 'package.json'))) return candidate;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/** Нормализует поле license: строка, объект {type}, массив или licenses[]. */
function licenseOf(pkg) {
  const raw = pkg.license ?? pkg.licenses;
  if (!raw) return 'UNKNOWN';
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw)) return raw.map(licenseOf).join(' OR ');
  if (typeof raw === 'object') return raw.type ?? 'UNKNOWN';
  return 'UNKNOWN';
}

/** Тексты лицензий и copyright из каталога пакета. */
function licenseTexts(dir) {
  const texts = [];
  for (const name of readdirSync(dir)) {
    if (!LICENSE_FILE.test(name)) continue;
    const file = join(dir, name);
    if (!statSync(file).isFile()) continue;
    texts.push({ name, text: readFileSync(file, 'utf8').trim() });
  }
  return texts;
}

/** Первая строка copyright из текста лицензии. */
function copyrightOf(text) {
  const match = /^\s*Copyright[^\n]*$/im.exec(text);
  return match ? match[0].trim() : null;
}

/** Собирает уникальные пакеты production-зависимостей. */
function collect() {
  const found = new Map();
  const queue = PACKAGES.map(p => ({ dir: join(root, p), from: join(root, p) }));
  const seenDirs = new Set();

  while (queue.length > 0) {
    const { dir, from } = queue.shift();
    if (seenDirs.has(dir)) continue;
    seenDirs.add(dir);
    const pkg = readPackageJson(dir);
    if (!pkg) continue;
    for (const dep of Object.keys(pkg.dependencies ?? {})) {
      // Внутренние пакеты репозитория не являются сторонними.
      if (dep.startsWith('@mdy-json-editor/')) continue;
      const depDir = resolvePackage(dep, from);
      if (!depDir) continue;
      const depPkg = readPackageJson(depDir);
      if (!depPkg) continue;
      const key = `${depPkg.name}@${depPkg.version}`;
      if (!found.has(key)) {
        found.set(key, { name: depPkg.name, version: depPkg.version, dir: depDir, license: licenseOf(depPkg) });
      }
      queue.push({ dir: depDir, from: depDir });
    }
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Группирует пакеты по лицензии и собирает тексты. */
function groupByLicense(packages) {
  const groups = new Map();
  for (const pkg of packages) {
    const id = pkg.license;
    if (!groups.has(id)) groups.set(id, { packages: [], texts: new Map() });
    const group = groups.get(id);
    group.packages.push(pkg);
    for (const { name, text } of licenseTexts(pkg.dir)) {
      if (!group.texts.has(text)) group.texts.set(text, { name, packages: [] });
      group.texts.get(text).packages.push(`${pkg.name}@${pkg.version}`);
    }
  }
  return groups;
}

const packages = collect();
const groups = groupByLicense(packages);
const unknown = packages.filter(p => !ALLOWED.has(p.license) && !p.license.includes(' OR '));
if (unknown.length > 0) {
  console.error('');
  console.error('ОШИБКА: у новых зависимостей лицензии, не разрешённые для проекта:');
  for (const p of unknown) console.error(`  ${p.name}@${p.version}: ${p.license}`);
  console.error('');
  console.error('Что делать: проверить лицензию и, если она допустима, добавить её в ALLOWED');
  console.error('в scripts/collect-licenses.mjs (и в --onlyAllow в package.json), затем');
  console.error('запустить `npm run licenses:collect` и закоммитить THIRD_PARTY_LICENSES.');
  process.exit(1);
}

const lines = [];
lines.push('THIRD PARTY LICENSES');
lines.push('====================');
lines.push('');
lines.push('JSON Table Editor — https://github.com/M-D-Y/mdy-json-editor');
lines.push('Copyright 2026 Muratov Dmitry');
lines.push('');
lines.push('This file lists the third-party dependencies distributed with the library and');
lines.push('reproduces the full text of their licenses, as required by the MIT and ISC');
lines.push('licenses. The list is generated by scripts/collect-licenses.mjs — do not edit');
lines.push('it by hand.');
lines.push('');
lines.push('Summary');
lines.push('-------');
for (const [id, group] of [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  lines.push(`${id}: ${group.packages.length} package(s)`);
  for (const pkg of group.packages) lines.push(`  - ${pkg.name}@${pkg.version}`);
}
lines.push('');

for (const [id, group] of [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  lines.push('='.repeat(78));
  lines.push(`${id}`);
  lines.push('='.repeat(78));
  lines.push('');
  lines.push(`Packages: ${group.packages.map(p => `${p.name}@${p.version}`).join(', ')}`);
  lines.push('');
  let index = 0;
  for (const [text, info] of group.texts) {
    index++;
    const copyright = copyrightOf(text);
    lines.push(`--- License text ${index} (${info.name}) ---`);
    // Copyright уже есть в тексте лицензии: отдельно выводим только если его там нет.
    if (copyright && !text.startsWith(copyright)) lines.push(copyright, '');
    lines.push(text);
    lines.push('');
  }
  if (group.texts.size === 0) {
    lines.push('No license file was found in the package; the license is declared in its');
    lines.push('package.json only.');
    lines.push('');
  }
}

const output = lines.join('\n').replace(/\r\n/g, '\n') + '\n';

if (checkOnly) {
  const current = existsSync(outFile) ? readFileSync(outFile, 'utf8').replace(/\r\n/g, '\n') : '';
  if (current !== output) {
    console.error('THIRD_PARTY_LICENSES устарел: запустите node scripts/collect-licenses.mjs');
    process.exit(1);
  }
  console.log('THIRD_PARTY_LICENSES актуален');
  process.exit(0);
}

writeFileSync(outFile, output);
console.log(`THIRD_PARTY_LICENSES: ${packages.length} пакет(ов), ${groups.size} лицензий, ${relative(root, outFile)}`);
