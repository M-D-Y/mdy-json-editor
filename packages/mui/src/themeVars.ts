// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import { useMemo } from 'react';
import { useTheme, type Theme } from '@mui/material/styles';
import type { CSSProperties } from 'react';

/** Переменные поля, которые заполняются из темы MUI. */
export type JteThemeVars = Record<`--jte-${string}`, string>;

/** Значение палитры: theme.vars (если включён CSS-vars) или обычная палитра. */
function paletteColor(theme: Theme, key: string): string | undefined {
  const vars = (theme as unknown as { vars?: { palette?: Record<string, string> } }).vars;
  const fromVars = vars?.palette?.[key];
  if (fromVars) return fromVars;
  const palette = theme.palette as unknown as Record<string, { main?: string; contrastText?: string; light?: string; dark?: string } | string>;
  const value = palette[key];
  if (typeof value === 'string') return value;
  return value?.main;
}

/** Текст на акцентном фоне: contrastText или белый/чёрный по яркости. */
function contrastOn(color: string | undefined, fallback: string): string {
  if (!color) return fallback;
  const hex = /^#([0-9a-f]{6})$/i.exec(color);
  if (!hex) return fallback;
  const n = parseInt(hex[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  // Относительная яркость по sRGB.
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return luminance > 0.6 ? '#000000' : '#ffffff';
}

/**
 * Переменные --jte-* из темы MUI: палитра, шрифт, радиус, границы.
 * Работает с theme.vars (CSS-vars) и с обычной палитрой; светлая и тёмная тема —
 * по theme.palette.mode.
 */
export function themeVars(theme: Theme): JteThemeVars {
  const dark = theme.palette.mode === 'dark';
  const primary = paletteColor(theme, 'primary');
  const error = paletteColor(theme, 'error');
  const warning = paletteColor(theme, 'warning');
  const success = paletteColor(theme, 'success');
  const info = paletteColor(theme, 'info');
  const text = theme.palette.text;
  const background = theme.palette.background;
  const divider = theme.palette.divider;
  const vars: JteThemeVars = {
    '--jte-font': theme.typography.fontFamily ?? 'inherit',
    '--jte-font-size': `${theme.typography.fontSize ?? 13}px`,
    '--jte-fg': text.primary,
    '--jte-muted': text.secondary,
    '--jte-border': divider,
    '--jte-bg': background.paper,
    '--jte-head-bg': dark ? background.default : theme.palette.action.hover,
    '--jte-hover': theme.palette.action.hover,
    '--jte-active': theme.palette.action.selected,
    '--jte-active-border': primary ?? divider,
    '--jte-accent': primary ?? divider,
    '--jte-on-accent': contrastOn(primary, dark ? '#000000' : '#ffffff'),
    '--jte-error': error ?? text.primary,
    '--jte-error-bg': theme.palette.action.hover,
    '--jte-warning': warning ?? text.primary,
    '--jte-warning-bg': theme.palette.action.hover,
    '--jte-warning-border': warning ?? divider,
    '--jte-type-string': success ?? text.primary,
    '--jte-type-number': warning ?? text.primary,
    '--jte-type-integer': warning ?? text.primary,
    '--jte-type-boolean': info ?? text.primary,
    '--jte-type-null': text.secondary,
    '--jte-type-object': primary ?? text.primary,
    '--jte-type-array': info ?? primary ?? text.primary,
    '--jte-radius': `${theme.shape.borderRadius}px`,
  };
  return vars;
}

/** Стиль контейнера поля с переменными темы. */
export function useJteThemeVars(): CSSProperties {
  const theme = useTheme();
  return useMemo(() => themeVars(theme) as CSSProperties, [theme]);
}
