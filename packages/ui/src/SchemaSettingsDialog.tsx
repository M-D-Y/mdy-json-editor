// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// ─── Настройки отображения диаграммы схемы ───────────────────────────────────
// Модальное окно: ширины блоков, отступы, показ деталей/плейсхолдеров/описаний,
// предустановленные профили и сохранение/загрузка пользовательского профиля.

import { useEffect, useState } from 'react';
import { useT } from './i18n.js';
import {
  SCHEMA_DISPLAY_PRESETS,
  normalizeDisplaySettings,
  parseSchemaDisplayProfile,
  serializeSchemaDisplayProfile,
  type SchemaDisplayPresetName,
  type SchemaDisplaySettings,
} from '@mdy-json-editor/core';

export interface SchemaSettingsDialogProps {
  open: boolean;
  settings: SchemaDisplaySettings;
  onChange: (next: SchemaDisplaySettings) => void;
  onClose: () => void;
  onLoadProfile?: () => Promise<{ name: string; text: string } | null>;
  onSaveProfile?: (text: string, suggestedName: string) => Promise<boolean>;
  onError?: (message: string) => void;
}

/** Модальное окно «JSON Schema display configuration». */
export function SchemaSettingsDialog({
  open,
  settings,
  onChange,
  onClose,
  onLoadProfile,
  onSaveProfile,
  onError,
}: SchemaSettingsDialogProps) {
  const { t } = useT();
  const [preset, setPreset] = useState<SchemaDisplayPresetName>('default');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const update = (patch: Partial<SchemaDisplaySettings>): void => {
    onChange(normalizeDisplaySettings({ ...settings, ...patch }));
  };

  const setWidthMin = (value: number): void => {
    update({ widths: { min: Math.min(value, settings.widths.max), max: settings.widths.max } });
  };
  const setWidthMax = (value: number): void => {
    update({ widths: { min: settings.widths.min, max: Math.max(value, settings.widths.min) } });
  };

  return (
    <div
      className="jte-schema-modal-backdrop"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="jte-schema-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('schema.settings.title')}
      >
        <header className="jte-schema-modal-head">
          <h3>{t('schema.settings.title')}</h3>
          <button type="button" className="jte-tool" onClick={onClose} aria-label={t('schema.settings.close')}>
            {t('common.close')}
          </button>
        </header>
        <div className="jte-schema-modal-body">
          <fieldset className="jte-schema-settings-group">
            <legend>{t('schema.settings.widths')}</legend>
            <label className="jte-schema-settings-row">
              <span>{t('schema.settings.min')}</span>
              <input
                type="range"
                min={100}
                max={460}
                step={10}
                value={settings.widths.min}
                aria-label={t('schema.settings.minWidth')}
                onChange={event => setWidthMin(Number(event.target.value))}
              />
              <span className="jte-schema-settings-value">{settings.widths.min}px</span>
            </label>
            <label className="jte-schema-settings-row">
              <span>{t('schema.settings.max')}</span>
              <input
                type="range"
                min={settings.widths.min}
                max={600}
                step={10}
                value={settings.widths.max}
                aria-label={t('schema.settings.maxWidth')}
                onChange={event => setWidthMax(Number(event.target.value))}
              />
              <span className="jte-schema-settings-value">{settings.widths.max}px</span>
            </label>
          </fieldset>

          <fieldset className="jte-schema-settings-group">
            <legend>{t('schema.settings.distances')}</legend>
            <label className="jte-schema-settings-row">
              <span>{t('schema.settings.parentChild')}</span>
              <input
                type="range"
                min={16}
                max={120}
                step={4}
                value={settings.distances.parentChild}
                aria-label={t('schema.settings.parentChildDistance')}
                onChange={event =>
                  update({ distances: { ...settings.distances, parentChild: Number(event.target.value) } })
                }
              />
              <span className="jte-schema-settings-value">{settings.distances.parentChild}px</span>
            </label>
            <label className="jte-schema-settings-row">
              <span>{t('schema.settings.childChild')}</span>
              <input
                type="range"
                min={8}
                max={80}
                step={4}
                value={settings.distances.childChild}
                aria-label={t('schema.settings.childChildDistance')}
                onChange={event =>
                  update({ distances: { ...settings.distances, childChild: Number(event.target.value) } })
                }
              />
              <span className="jte-schema-settings-value">{settings.distances.childChild}px</span>
            </label>
          </fieldset>

          <fieldset className="jte-schema-settings-group">
            <legend>{t('schema.settings.showInDiagram')}</legend>
            <label className="jte-schema-check">
              <input
                type="checkbox"
                checked={settings.showDetails}
                onChange={event => update({ showDetails: event.target.checked })}
              />
              <span>{t('schema.settings.details')}</span>
            </label>
            <label className="jte-schema-check">
              <input
                type="checkbox"
                checked={settings.placeholders}
                onChange={event => update({ placeholders: event.target.checked })}
              />
              <span>{t('schema.settings.placeholders')}</span>
            </label>
            <label className="jte-schema-check">
              <input
                type="checkbox"
                checked={settings.descriptions.show}
                onChange={event =>
                  update({ descriptions: { ...settings.descriptions, show: event.target.checked } })
                }
              />
              <span>{t('schema.settings.descriptions')}</span>
            </label>
            <label className="jte-schema-settings-row">
              <span>{t('schema.settings.limitWidth')}</span>
              <input
                type="range"
                min={120}
                max={480}
                step={10}
                value={settings.descriptions.limitWidth}
                disabled={!settings.descriptions.show}
                aria-label={t('schema.settings.descriptionWidth')}
                onChange={event =>
                  update({ descriptions: { ...settings.descriptions, limitWidth: Number(event.target.value) } })
                }
              />
              <span className="jte-schema-settings-value">{settings.descriptions.limitWidth}px</span>
            </label>
          </fieldset>

          <fieldset className="jte-schema-settings-group">
            <legend>{t('schema.settings.profiles')}</legend>
            <div className="jte-schema-profile-row">
              <label className="jte-schema-inline-field">
                <span>{t('schema.settings.predefined')}</span>
                <select
                  className="jte-schema-select"
                  aria-label={t('schema.settings.predefined')}
                  value={preset}
                  onChange={event => setPreset(event.target.value as SchemaDisplayPresetName)}
                >
                  <option value="default">{t('schema.settings.preset.default')}</option>
                  <option value="compact">{t('schema.settings.preset.compact')}</option>
                  <option value="detailed">{t('schema.settings.preset.detailed')}</option>
                </select>
              </label>
              <button
                type="button"
                className="jte-tool"
                onClick={() => onChange(normalizeDisplaySettings(SCHEMA_DISPLAY_PRESETS[preset]))}
              >
                {t('common.apply')}
              </button>
            </div>
            <div className="jte-schema-profile-row">
              {onSaveProfile && (
                <button
                  type="button"
                  className="jte-tool"
                  onClick={() => {
                    void onSaveProfile(serializeSchemaDisplayProfile(settings), 'schema-display.json').catch(error => {
                      onError?.(error instanceof Error ? error.message : String(error));
                    });
                  }}
                >
                  {t('schema.settings.profileSave')}
                </button>
              )}
              {onLoadProfile && (
                <button
                  type="button"
                  className="jte-tool"
                  onClick={() => {
                    void onLoadProfile()
                      .then(file => {
                        if (!file) return;
                        const parsed = parseSchemaDisplayProfile(file.text);
                        if (!parsed.ok) {
                          onError?.(t('schema.error.settingsProfileInvalid', { name: file.name, error: parsed.error }));
                          return;
                        }
                        onChange(parsed.settings);
                      })
                      .catch(error => onError?.(error instanceof Error ? error.message : String(error)));
                  }}
                >
                  {t('schema.settings.profileLoad')}
                </button>
              )}
            </div>
          </fieldset>
        </div>
      </div>
    </div>
  );
}
