// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


export { EmbeddedJsonField } from './EmbeddedJsonFieldRoot.js';
export type { EmbeddedJsonFieldProps } from './EmbeddedJsonField.js';
export { JsonFieldTrigger, type JsonFieldTriggerProps, type JsonFieldTriggerHandle, type FieldTriggerMode } from './JsonFieldTrigger.js';
export { JsonFieldDialog, type JsonFieldDialogProps, type JsonFieldDialogFieldProps } from './JsonFieldDialog.js';
export { TreeTable, type TreeTableProps, type TreeTableHandle, type ColumnId } from './TreeTable.js';
export { Messages, type MessagesProps } from './Messages.js';
export { SchemaDiagram, type SchemaDiagramProps } from './SchemaDiagram.js';
export { AppIcon } from './icons.js';
export { useEditor } from './useEditor.js';
export type { TextLocation, TextViewHandle } from './textView.js';
export {
  displayKey,
  displayType,
  displayValue,
  editableValueText,
  previewOf,
  SCALAR_TYPES,
  VALUE_TYPES,
} from './format.js';

export { parseScalar, defaultOf, convertScalar, uniqueKey } from './editing.js';

export {
  I18nProvider,
  useT,
  registerLocale,
  getLocaleMessages,
  formatEditError,
  describeLocale,
  ru,
  en,
  BUILTIN_LOCALES,
} from './i18n.js';
export type { I18nProviderProps, LocaleCode, Messages as LocaleMessages, MessageKey } from './i18n.js';
export type { LocaleInfo } from './locales/index.js';
