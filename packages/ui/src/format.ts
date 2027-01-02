// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import type { DocNode, ScalarValue } from '@mdy-json-editor/core/document/types';

/** Отображаемое имя строки: ключ, индекс элемента или обозначение корня. */
export function displayKey(node: DocNode): string {
  if (node.key !== null) return node.key;
  if (node.index !== null) return `[${node.index}]`;
  return '(root)';
}

/** Краткое содержимое контейнера: `{name, age, …}` или `["a", "b", …]`. */
export function previewOf(node: DocNode): string {
  const count = node.children.length;
  if (count === 0) return node.kind === 'array' ? '[]' : '{}';
  const parts = node.children.slice(0, 3).map(child => {
    if (node.kind === 'array') return child.kind === 'value' ? displayValue(child.value) : child.kind === 'array' ? '[…]' : '{…}';
    return child.key ?? String(child.index ?? '');
  });
  const more = count > parts.length ? ', …' : '';
  return node.kind === 'array' ? `[${parts.join(', ')}${more}]` : `{${parts.join(', ')}${more}}`;
}

/** Превью свёрнутого контейнера со стрелкой: ▸ Object · 3 — видно, что узел раскрывается. */
export function collapsedPreviewOf(node: DocNode): string {
  return `▸ ${previewOf(node)}`;
}

/** Скаляр в виде текста для ячейки: строки — в кавычках, остальные как есть. */
export function displayValue(value: ScalarValue): string {
  if (value === null) return 'null';
  if (value === undefined) return '';
  if (typeof value === 'string') return `"${value}"`;
  return String(value);
}

/** Начальный текст редактора значения: null и пустая строка редактируются с пустого поля. */
export function editableValueText(value: ScalarValue): string {
  return value === null ? '' : String(value);
}

/** Тип значения как его показывает колонка Type: у контейнеров — со счётчиком детей. */
export function displayType(node: DocNode): string {
  if (node.kind === 'object') return `object {${node.children.length}}`;
  if (node.kind === 'array') return `array [${node.children.length}]`;
  return node.valueType;
}

/** Список скалярных типов для выбора. */
export const SCALAR_TYPES = ['string', 'integer', 'number', 'boolean', 'null'] as const;

/** Все типы, которые можно назначить узлу. */
export const VALUE_TYPES = ['string', 'integer', 'number', 'boolean', 'null', 'object', 'array'] as const;
