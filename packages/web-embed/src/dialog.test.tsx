// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

import { describe, expect, it, vi } from '@jest/globals';
import { render, screen, fireEvent } from '@testing-library/react';
import { JsonFieldDialog, JsonFieldTrigger } from './dialog.js';

describe('web-embed opt-in dialog entry', () => {
  it('renders a modal dialog and applies the edited JSON', () => {
    const onChange = jest.fn();
    const onClose = jest.fn();
    const { container } = render(<JsonFieldDialog open value={'{"a": 1}'} onChange={onChange} onClose={onClose} title="Edit" locale="en" />);
    expect(screen.getByRole('dialog', { name: 'Edit' })).toBeTruthy();
    const row = Array.from(container.querySelectorAll('.jte-row')).find(r => r.querySelector('.jte-key-text')?.textContent === 'a') as HTMLElement;
    fireEvent.mouseDown(row.querySelector('[data-column="value"]') as HTMLElement);
    fireEvent.keyDown(container.querySelector('[role="treegrid"]') as HTMLElement, { key: 'Enter' });
    const input = screen.getByLabelText('Value');
    fireEvent.change(input, { target: { value: '2' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onChange.mock.calls[0][0]).toBe('{"a": 2}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it('edits inline through JsonFieldTrigger', () => {
    const onChange = jest.fn();
    render(<JsonFieldTrigger value={'{"a": 1}'} onChange={onChange} mode="inline" locale="en" />);
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByRole('treegrid')).toBeTruthy();
  });
  it('renders the trigger in dialog mode', () => {
    render(<JsonFieldTrigger value={'{"a": 1}'} mode="dialog" />);
    expect(screen.getByRole('button')).toBeTruthy();
  });
});
