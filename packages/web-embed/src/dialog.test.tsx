// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { JsonFieldDialog, JsonFieldTrigger } from './dialog.js';

describe('web-embed opt-in dialog entry', () => {
  it('renders a modal dialog and applies the edited JSON', () => {
    const onChange = vi.fn();
    const onClose = vi.fn();
    render(<JsonFieldDialog open value={'{"a": 1}'} onChange={onChange} onClose={onClose} title="Edit" locale="en" />);
    expect(screen.getByRole('dialog', { name: 'Edit' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onChange).toHaveBeenCalledWith('{"a": 1}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it('renders the trigger in dialog mode', () => {
    render(<JsonFieldTrigger value={'{"a": 1}'} mode="dialog" />);
    expect(screen.getByRole('button')).toBeTruthy();
  });
});
