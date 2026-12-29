// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { cloneElement, createElement, isValidElement, type ReactElement } from 'react';
import { render as rtlRender, type RenderOptions, type RenderResult } from '@testing-library/react';
import { I18nProvider } from '@mdy-json-editor/ui';

export * from '@testing-library/react';

/** English labels for legacy MUI tests: inject locale into the top-level rendered element and its immediate child. */
function localize(element: ReactElement): ReactElement {
  const props = (element.props ?? {}) as Record<string, unknown>;
  const withLocale = 'locale' in props ? element : cloneElement(element, { locale: 'en' } as Record<string, unknown>);
  const child = (withLocale.props as { children?: unknown } | undefined)?.children;
  if (isValidElement(child)) {
    const childProps = (child.props ?? {}) as Record<string, unknown>;
    const updated = 'locale' in childProps ? child : cloneElement(child, { locale: 'en' } as Record<string, unknown>);
    return cloneElement(withLocale, undefined, updated);
  }
  return withLocale;
}

export function render(ui: ReactElement, options?: RenderOptions): RenderResult {
  return rtlRender(localize(ui), { ...options, wrapper: ({ children }) => createElement(I18nProvider, { locale: 'en' }, children) });
}
