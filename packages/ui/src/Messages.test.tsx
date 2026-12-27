// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Messages } from './Messages.js';

it('renders nothing without diagnostics', () => {
  const { container } = render(<Messages diagnostics={[]} />);
  expect(container.firstChild).toBeNull();
});

it('lists errors with positions and reports selection', () => {
  const picked: number[] = [];
  render(
    <Messages
      diagnostics={[
        { severity: 'error', message: 'Value expected', line: 3, column: 8, offset: 20, length: 1 },
        { severity: 'warning', message: 'Tabs', line: 5, column: 1, offset: 40, length: 1 },
      ]}
      onSelect={d => picked.push(d.line)}
    />,
  );
  const items = screen.getAllByRole('listitem');
  expect(items.length).toBe(2);
  expect(items[0].textContent).toContain('3:8');
  expect(items[0].textContent).toContain('Value expected');
  items[1].click();
  expect(picked).toEqual([5]);
});
