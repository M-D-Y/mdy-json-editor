// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

import { build } from 'esbuild';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { jsxOptions, cssImportPlugin, testSourcePlugin } from './esbuild-options.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [pkg, outputArg, filter] = process.argv.slice(2);
if (!pkg || !outputArg) throw new Error('Usage: node scripts/test-bundle.mjs <package> <output> [filter]');
const work = resolve(outputArg);
const source = join(root, 'packages', pkg, 'src');
if (!existsSync(source)) throw new Error(`Package source not found: ${source}`);
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
const files = readdirSync(source, { recursive: true, withFileTypes: true })
  .filter(e => e.isFile() && /\.test\.[tj]sx?$/.test(e.name))
  .map(e => join(e.parentPath, e.name))
  .filter(file => !filter || relative(source, file).replaceAll('\\', '/').includes(filter));
if (files.length === 0) throw new Error(`No tests for ${pkg}${filter ? ` matching ${filter}` : ''}`);
let generated = 0;
for (const file of files) {
  const rel = relative(source, file).replaceAll('\\', '/');
  const outfile = join(work, rel.replace(/\.tsx?$/, '.test.cjs'));
  // Bundle everything except Node built-ins and @jest/globals: esbuild interops
  // ESM-only packages (MUI 7) correctly, while the require(esm) interop differs between Node versions.
  await build({
    entryPoints: [file],
    outfile,
    bundle: true,
    format: 'cjs',
    platform: 'node',
    banner: { js: 'const importMetaUrl = require("node:url").pathToFileURL(__filename);' },
    ...jsxOptions(),
    plugins: [cssImportPlugin, testSourcePlugin],
    external: ['@jest/globals'],
    loader: { '.png': 'dataurl', '.svg': 'dataurl', '.css': 'empty' },
    logLevel: 'warning',
    define: { 'import.meta.url': 'importMetaUrl' },
  });
  generated++;
}
const setup = join(work, 'setup.cjs');
if (existsSync(join(source, 'test-setup.ts'))) {
  await build({
    entryPoints: [join(source, 'test-setup.ts')],
    outfile: setup,
    bundle: true,
    format: 'cjs',
    platform: 'node',
    ...jsxOptions(),
    plugins: [cssImportPlugin, testSourcePlugin],
    external: ['@jest/globals'],
    logLevel: 'warning',
  });
}
const settings = {
  rootDir: work,
  testEnvironment: 'jsdom',
  testEnvironmentOptions: { url: 'http://localhost/' },
  testMatch: ['**/*.test.cjs'],
  setupFilesAfterEnv: existsSync(setup) ? [setup] : [],
  transform: {},
  testTimeout: 20000,
  moduleDirectories: ['node_modules', join(root, 'node_modules')],
};
writeFileSync(join(work, 'jest.config.cjs'), `module.exports = ${JSON.stringify(settings, null, 2)};\n`);
console.log(`esbuild bundled ${generated} test file(s) for ${pkg} (${relative(root, work)})`);
