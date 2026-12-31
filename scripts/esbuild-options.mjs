// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

/** Shared JSX transform for browser applications and their test bundles. */
export function jsxOptions(dev = false) {
  return {
    jsx: 'automatic',
    ...(dev ? { jsxDev: true } : {}),
    target: 'es2020',
  };
}

/** Keep application styles in source order, leaving CSS to the caller's linker. */
export const cssImportPlugin = {
  name: 'styles',
  setup(build) {
    build.onResolve({ filter: /\.css$/ }, args => ({ path: args.path, namespace: 'css-import' }));
    build.onLoad({ filter: /.*/, namespace: 'css-import' }, () => ({ contents: '', loader: 'js' }));
  },
};

import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/** Replace package imports by self-contained files in workspace tests. */
export const testSourcePlugin = {
  name: 'test-source',
  setup(build) {
    // Vitest import compatibility: tests migrated to @jest/globals, but source
    // modules may still import 'vitest' — map it for the transition.
    build.onResolve({ filter: /^jsonc-parser$/ }, () => ({ path: resolve(fileURLToPath(new URL('../', import.meta.url)), 'node_modules/jsonc-parser/lib/esm/main.js') }));
    build.onResolve({ filter: /^vitest$/ }, () => ({ path: '@jest/globals', external: true }));
    build.onResolve({ filter: /^@mdy-json-editor\/(core|ui|web-embed|mui)(\/.+)?$/ }, args => {
      const [, pkg, sub] = args.path.match(/^@mdy-json-editor\/(core|ui|web-embed|mui)(\/.+)?$/);
      const dirEntries = ['dialog', 'embedded-json-field', 'text'];
      const leaf = sub ? sub.slice(1) : '';
      const target = dirEntries.includes(leaf) && existsSync(resolve(fileURLToPath(new URL('../', import.meta.url)), `packages/${pkg}/src`, leaf)) ? `${leaf}/index.ts` : leaf && !leaf.includes('.') ? `${leaf}.ts` : leaf || 'index.ts';
      return { path: resolve(fileURLToPath(new URL('../', import.meta.url)), `packages/${pkg}/src`, target) };
    });
  },
};
