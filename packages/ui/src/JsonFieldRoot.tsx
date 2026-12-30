// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// Обёртка компонента: если проп locale не задан, язык берётся из внешнего I18nProvider;
// по умолчанию — русский. locale задаёт язык только для этого компонента.
import { useMemo, type ReactNode } from 'react';
import { I18nProvider, en, ru, type Messages as LocaleMessages } from './i18n.js';
import { JsonFieldInner, type JsonFieldProps } from './JsonField.js';

/** Публичное поле: локальные locale/messages создают провайдер для этого компонента. */
export function JsonFieldRoot(props: JsonFieldProps): ReactNode {
  if (props.locale === undefined && props.messages === undefined) return <JsonFieldInner {...props} />;
  const locale = props.locale ?? 'ru';
  const messages = props.messages;
  const providerMessages = useMemo(() => ({ ru, en, ...(messages ?? {}) }), [messages]);
  return (
    <I18nProvider locale={locale} messages={providerMessages}>
      <JsonFieldInner {...props} />
    </I18nProvider>
  );
}

export { JsonFieldRoot as JsonField };
