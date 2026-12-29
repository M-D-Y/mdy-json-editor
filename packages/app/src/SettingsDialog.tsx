// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// Диалог настроек (§9): выбор YAML-парсера, темы и языка; быстрый вариант в MVP заблокирован (§4.4).
import { useEffect, useState } from 'react';
import { useT, type LocaleCode } from '@mdy-json-editor/ui';

export type YamlParserChoice = 'yaml' | 'ast';
/** Тема приложения. */
export type ThemeChoice = 'light' | 'dark' | 'system';

export interface SettingsDialogProps {
  open: boolean;
  value: YamlParserChoice;
  theme: ThemeChoice;
  language?: LocaleCode;
  onSave: (value: YamlParserChoice, theme: ThemeChoice, language: LocaleCode) => void;
  onClose: () => void;
}

/** Диалог настроек: тема приложения, язык и «YAML parser» (быстрый парсер заблокирован). */
export function SettingsDialog({ open, value, theme, language = 'ru', onSave, onClose }: SettingsDialogProps) {
  const { t } = useT();
  const [choice, setChoice] = useState<YamlParserChoice>(value);
  const [themeChoice, setThemeChoice] = useState<ThemeChoice>(theme);
  const [languageChoice, setLanguageChoice] = useState<LocaleCode>(language);
  useEffect(() => {
    if (open) {
      setChoice(value);
      setThemeChoice(theme);
      setLanguageChoice(language);
    }
  }, [open, value, theme, language]);
  if (!open) return null;
  return (
    <div
      className="settings-backdrop"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="settings-dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <h2 className="settings-title" id="settings-title">
          {t('app.settings.title')}
        </h2>
        <fieldset className="settings-group">
          <legend>{t('app.settings.theme')}</legend>
          {(
            [
              ['light', t('app.settings.theme.light'), t('app.settings.themeHint.light')],
              ['dark', t('app.settings.theme.dark'), t('app.settings.themeHint.dark')],
              ['system', t('app.settings.theme.system'), t('app.settings.themeHint.system')],
            ] as const
          ).map(([id, label, hint]) => (
            <label className="settings-option" key={id}>
              <input
                type="radio"
                name="app-theme"
                value={id}
                checked={themeChoice === id}
                onChange={() => setThemeChoice(id)}
              />
              <span>
                <strong>{label}</strong> — {hint}
              </span>
            </label>
          ))}
        </fieldset>
        <fieldset className="settings-group">
          <legend>{t('app.settings.language')}</legend>
          {(
            [
              ['ru', t('app.settings.language.ru')],
              ['en', t('app.settings.language.en')],
            ] as const
          ).map(([id, label]) => (
            <label className="settings-option" key={id}>
              <input
                type="radio"
                name="app-language"
                value={id}
                checked={languageChoice === id}
                onChange={() => setLanguageChoice(id)}
              />
              <span>
                <strong>{label}</strong>
              </span>
            </label>
          ))}
        </fieldset>
        <fieldset className="settings-group">
          <legend>{t('app.settings.yamParser')}</legend>
          <label className="settings-option">
            <input
              type="radio"
              name="yaml-parser"
              value="yaml"
              checked={choice === 'yaml'}
              onChange={() => setChoice('yaml')}
            />
            <span>
              <strong>{t('app.settings.ymlYaml')}</strong> — {t('app.settings.ymlYamlHint')}
            </span>
          </label>
          <label className="settings-option settings-disabled" title={t('app.settings.yamlNotAvailableTitle')}>
            <input type="radio" name="yaml-parser" value="ast" disabled checked={false} onChange={() => undefined} />
            <span>
              <strong>{t('app.settings.fastParser')}</strong> — {t('app.settings.ymlAstHint')}
            </span>
          </label>
          <p className="settings-note">{t('app.settings.note')}</p>
        </fieldset>
        <div className="settings-foot">
          <button type="button" className="tool" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="tool tool-primary" onClick={() => onSave(choice, themeChoice, languageChoice)}>
            {t('common.save')}
          </button>
        </div>
      </div>
    </div>
  );
}
