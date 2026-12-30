// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { EmbeddedJsonField } from './index.js';

describe('web-embed lightweight entry', () => {
  it('renders and synchronizes a controlled JSON value', () => {
    const { rerender } = render(<EmbeddedJsonField value={'{"a": 1}'} label="Config" locale="en" />);
    expect(screen.getByText('Config')).toBeTruthy();
    expect(screen.getByRole('treegrid')).toBeTruthy();
    expect(screen.getByTitle('Document type').textContent).toContain('JSON');
    rerender(<EmbeddedJsonField value={'{"a": 2}'} label="Config" locale="en" />);
    expect(screen.getByRole('treegrid').textContent).toContain('2');
  });
  it('applies a custom locale without changing component code', () => {
    const messages = { de: { 'field.documentType': 'Dokumenttyp' } };
    render(<EmbeddedJsonField value={'{"a": 1}'} locale="de" messages={messages} />);
    expect(screen.getByTitle('Dokumenttyp')).toBeTruthy();
  });
});
