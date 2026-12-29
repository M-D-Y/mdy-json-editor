// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// Обёртка над @testing-library/react для unit-тестов UI: большинство тестов проверяют
// английские подписи, поэтому компоненты рендерятся в I18nProvider с locale="en".
// Тесты конкретных локалей импортируют render/screen напрямую из @testing-library/react.
import { cloneElement, createElement, type ReactElement } from 'react';
import { render as rtlRender, type RenderOptions, type RenderResult } from '@testing-library/react';
import { I18nProvider } from './i18n.js';

export * from '@testing-library/react';

export function render(ui: ReactElement, options?: RenderOptions): RenderResult {
  // Под тестами локаль задаётся пропом (как в приложении), поэтому подставляем её,
  // если тест явно не указал свою. Так проверяются английские подписи без правки компонентов.
  const props = (ui.props ?? {}) as Record<string, unknown>;
  const localized = 'locale' in props ? ui : cloneElement(ui, { locale: 'en' } as Record<string, unknown>);
  return rtlRender(localized, { ...options, wrapper: ({ children }) => createElement(I18nProvider, { locale: 'en' }, children) });
}
