// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

import { expect, it } from 'vitest';
import { createYamlEditor } from './yaml.js';

it('activates YAML backend through the opt-in entry', () => {
  const editor = createYamlEditor({ text: 'a: 1\n' });
  expect(editor.format).toBe('yaml');
  expect(editor.valid).toBe(true);
});
