// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

import { parse } from 'yaml';

/** Characters visible in a compact raw-document preview below a demo field. */
export const RAW_TEXT_LIMIT = 1800;

/** Detects YAML before JSON so YAML-only documents still get a JSON preview. */
function looksLikeYaml(text: string): boolean {
  const trimmed = text.trimStart();
  if (!trimmed) return false;
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return true;
  return /^\s*(?:-\s|#|[^\s"{[\],:}]+\s*:)/m.test(text) && !trimmed.endsWith('}') && !trimmed.endsWith(']');
}

/** Converts YAML to JSON-like text for the preview; JSON input is kept as the source text. */
export function rawDocumentPreview(text: string, format: 'json' | 'yaml' | 'auto' = 'auto'): string {
  let json = text;
  if (format === 'yaml' || (format === 'auto' && looksLikeYaml(text))) {
    try {
      json = JSON.stringify(parse(text), null, 2) ?? text;
    } catch {
      json = text;
    }
  }
  return json.length > RAW_TEXT_LIMIT ? `${json.slice(0, RAW_TEXT_LIMIT).trimEnd()}\n…` : json;
}
