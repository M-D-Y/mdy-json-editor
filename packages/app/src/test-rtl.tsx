// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { cloneElement, createElement, type ReactElement } from 'react';
import { render as rtlRender, type RenderOptions, type RenderResult } from '@testing-library/react';
import { I18nProvider } from '@mdy-json-editor/ui';

export * from '@testing-library/react';

export function render(ui: ReactElement, options?: RenderOptions): RenderResult {
  const props = (ui.props ?? {}) as Record<string, unknown>;
  const localized = 'locale' in props ? ui : cloneElement(ui, { locale: 'en' } as Record<string, unknown>);
  return rtlRender(localized, { ...options, wrapper: ({ children }) => createElement(I18nProvider, { locale: 'en' }, children) });
}
