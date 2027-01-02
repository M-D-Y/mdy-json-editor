// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

import { expect, it } from '@jest/globals';
import { createYamlEditor } from './yaml.js';
import { render, screen } from '@testing-library/react';
import { EmbeddedJsonField } from './index.js';
import { createElement } from 'react';

it('activates YAML backend through the opt-in entry', () => {
  const editor = createYamlEditor({ text: 'a: 1\n' });
  expect(editor.format).toBe('yaml');
  expect(editor.valid).toBe(true);
});

it('renders YAML in EmbeddedJsonField after the opt-in import', () => {
  const yaml = ['name: demo', ''].join(String.fromCharCode(10));
  render(createElement(EmbeddedJsonField, { value: yaml, locale: 'en' }));
  expect(screen.getByTitle('Document type').textContent).toContain('YAML');
});
