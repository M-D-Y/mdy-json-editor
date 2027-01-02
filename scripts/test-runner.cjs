// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

// Bundle one workspace test with esbuild, then execute it with Jest's test runner
// and jsdom. Application code is bundled from source, while Node built-ins remain
// external and Jest provides the normal module loader for dependencies.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const pkg = process.argv[2];
const filter = process.argv[3];
const output = path.join(root, '.tmp', 'jest-' + pkg);
const buildScript = path.join(root, 'scripts/test-bundle.mjs');
const build = spawnSync(process.execPath, [buildScript, pkg, output, ...(filter ? [filter] : [])], { cwd: root, stdio: 'inherit' });
if (build.status !== 0) process.exit(build.status ?? 1);
const jest = require.resolve('jest/bin/jest', { paths: [root] });
const result = spawnSync(process.execPath, [jest, '--config', path.join(output, 'jest.config.cjs'), '--runInBand', '--cache=false', '--watchman=false'], { cwd: root, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'test' } });
process.exit(result.status ?? 1);
