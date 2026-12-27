// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

import type { Plugin } from 'vite';

/** Встраивает JS и CSS в HTML, чтобы страница открывалась с диска (file://). */
export function inlineHtmlPlugin(): Plugin;
