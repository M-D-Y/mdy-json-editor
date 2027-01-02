// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

import { expect, it } from '@jest/globals';
import * as text from './text.js';
it('exports CodeEditor from the optional text entry', () => {
  expect(text.CodeEditor).toBeTruthy();
  expect(typeof text.errorMarks).toBe('function');
});
