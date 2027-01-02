// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

﻿import { describe, expect, it } from '@jest/globals';
import { createEditor } from '@mdy-json-editor/core/editor/editor';
describe('core JSON-only editor entry', () => {
  it('uses JSON for auto when YAML was not registered', () => {
    const editor = createEditor({ text: 'name: demo\n' });
    expect(editor.format).toBe('json');
    expect(editor.valid).toBe(false);
  });
  it('explains that explicit YAML needs opt-in registration', () => {
    expect(() => createEditor({ text: 'name: demo\n', format: 'yaml' })).toThrow(/YAML is not enabled/);
  });
});
