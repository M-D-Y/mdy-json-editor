// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

// Dev-режим настольного приложения без Vite: esbuild watch пересобирает
// renderer, main и preload; статический сервер отдаёт dist, а Electron
// перезапускается при изменении main/preload. Renderer после пересборки
// обновляется вручную (Ctrl+R).
import { context } from 'esbuild';
import http from 'node:http';
import { createRequire } from 'node:module';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(root, 'package.json'));
const electronBinary = require('electron') as unknown as string;
const port = 5199;

const server = http.createServer((request, response) => {
  const url = decodeURIComponent((request.url ?? '/').split('?')[0]);
  const file = join(root, 'dist', url === '/' ? 'index.html' : url.replace(/^\//, ''));
  if (!existsSync(file) || !statSync(file).isFile()) {
    response.writeHead(404).end('Not found');
    return;
  }
  response.writeHead(200, { 'content-type': extname(file) === '.css' ? 'text/css' : extname(file) === '.js' ? 'text/javascript' : 'text/html' });
  createReadStream(file).pipe(response);
});
await new Promise(resolveListen => server.listen(port, '127.0.0.1', resolveListen));

let electron: ChildProcess | null = null;
const startElectron = (): void => {
  electron?.kill();
  electron = spawn(electronBinary, [join(root, 'dist-electron/main.js')], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, APP_DEV_SERVER_URL: `http://127.0.0.1:${port}/` },
  });
  electron.on('exit', code => console.log(`electron exited (${code ?? 'signal'})`));
};

const writeIndexHtml = async (): Promise<void> => {
  // HTML статичен: renderer-сборка только обновляет index.js/index.css.
};

await context({
  entryPoints: [join(root, 'src/main.tsx')],
  outfile: join(root, 'dist/index.js'),
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2020',
  jsx: 'automatic',
  loader: { '.png': 'dataurl', '.svg': 'dataurl' },
  define: { 'process.env.NODE_ENV': '"development"' },
  logLevel: 'info',
  plugins: [{ name: 'renderer-log', setup(build) { build.onEnd(result => { if (!result.errors.length) { void writeIndexHtml(); console.log('renderer rebuilt — reload the window (Ctrl+R)'); } }); } }],
}).then(instance => instance.watch());

for (const entry of ['electron/main.ts', 'electron/preload.ts']) {
  await context({
    entryPoints: [join(root, entry)],
    outfile: join(root, 'dist-electron', entry.replace('electron/', '').replace(/\.ts$/, '.js')),
    bundle: true,
    format: 'cjs',
    platform: 'node',
    target: 'node20',
    external: ['electron'],
    logLevel: 'info',
    plugins: [{ name: 'electron-restart', setup(build) { build.onEnd(result => { if (!result.errors.length) { console.log(`${entry} rebuilt — restarting electron`); startElectron(); } }); } }],
  }).then(instance => instance.watch());
}

startElectron();
