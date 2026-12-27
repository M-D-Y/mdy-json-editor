// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import type { NodePath } from './types.js';

/** Идентификатор корня. */
export const ROOT_ID = '[]';

/** Ключ пути по массиву сегментов (без учёта повторяющихся ключей). */
export function pathToKey(path: NodePath): string {
  return JSON.stringify(path);
}

/** Читаемое представление пути: $.a.b[0].c. */
export function formatPath(path: NodePath): string {
  let out = '$';
  for (const seg of path) {
    if (typeof seg === 'number') out += `[${seg}]`;
    else if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(seg)) out += `.${seg}`;
    else out += `[${JSON.stringify(seg)}]`;
  }
  return out;
}
