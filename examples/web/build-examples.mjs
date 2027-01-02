// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

// Одноразовая сборка четырёх самодостаточных страниц демо (замена Vite на esbuild).
import { rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAllPages } from './assemble.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)));
await buildAllPages(root);
rmSync(join(root, '.tmp-build'), { recursive: true, force: true });
