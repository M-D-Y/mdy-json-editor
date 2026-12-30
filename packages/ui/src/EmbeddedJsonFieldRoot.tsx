// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// Обёртка компонента: если проп locale не задан, язык берётся из внешнего I18nProvider;
// по умолчанию — русский. locale задаёт язык только для этого компонента.
import { useMemo, type ReactNode } from 'react';
import { I18nProvider, en, ru, type Messages as LocaleMessages } from './i18n.js';
import { EmbeddedJsonFieldInner, type EmbeddedJsonFieldProps } from './EmbeddedJsonField.js';

/** Публичное поле: локальные locale/messages создают провайдер для этого компонента. */
export function EmbeddedJsonFieldRoot(props: EmbeddedJsonFieldProps): ReactNode {
  if (props.locale === undefined && props.messages === undefined) return <EmbeddedJsonFieldInner {...props} />;
  const locale = props.locale ?? 'ru';
  const messages = props.messages;
  const providerMessages = useMemo(() => ({ ru, en, ...(messages ?? {}) }), [messages]);
  return (
    <I18nProvider locale={locale} messages={providerMessages}>
      <EmbeddedJsonFieldInner {...props} />
    </I18nProvider>
  );
}

export { EmbeddedJsonFieldRoot as EmbeddedJsonField };
