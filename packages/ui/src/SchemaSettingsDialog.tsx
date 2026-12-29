// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// ─── Настройки отображения диаграммы схемы ───────────────────────────────────
// Модальное окно: ширины блоков, отступы, показ деталей/плейсхолдеров/описаний,
// предустановленные профили и сохранение/загрузка пользовательского профиля.

import { useEffect, useState } from 'react';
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
        aria-label="JSON Schema display configuration"
      >
        <header className="jte-schema-modal-head">
          <h3>JSON Schema display configuration</h3>
          <button type="button" className="jte-tool" onClick={onClose} aria-label="Close display settings">
            Close
          </button>
        </header>
        <div className="jte-schema-modal-body">
          <fieldset className="jte-schema-settings-group">
            <legend>Widths</legend>
            <label className="jte-schema-settings-row">
              <span>Min</span>
              <input
                type="range"
                min={100}
                max={460}
                step={10}
                value={settings.widths.min}
                aria-label="Minimum block width"
                onChange={event => setWidthMin(Number(event.target.value))}
              />
              <span className="jte-schema-settings-value">{settings.widths.min}px</span>
            </label>
            <label className="jte-schema-settings-row">
              <span>Max</span>
              <input
                type="range"
                min={settings.widths.min}
                max={600}
                step={10}
                value={settings.widths.max}
                aria-label="Maximum block width"
                onChange={event => setWidthMax(Number(event.target.value))}
              />
              <span className="jte-schema-settings-value">{settings.widths.max}px</span>
            </label>
          </fieldset>

          <fieldset className="jte-schema-settings-group">
            <legend>Distances</legend>
            <label className="jte-schema-settings-row">
              <span>Parent/Child</span>
              <input
                type="range"
                min={16}
                max={120}
                step={4}
                value={settings.distances.parentChild}
                aria-label="Parent/Child distance"
                onChange={event =>
                  update({ distances: { ...settings.distances, parentChild: Number(event.target.value) } })
                }
              />
              <span className="jte-schema-settings-value">{settings.distances.parentChild}px</span>
            </label>
            <label className="jte-schema-settings-row">
              <span>Child/Child</span>
              <input
                type="range"
                min={8}
                max={80}
                step={4}
                value={settings.distances.childChild}
                aria-label="Child/Child distance"
                onChange={event =>
                  update({ distances: { ...settings.distances, childChild: Number(event.target.value) } })
                }
              />
              <span className="jte-schema-settings-value">{settings.distances.childChild}px</span>
            </label>
          </fieldset>

          <fieldset className="jte-schema-settings-group">
            <legend>Show in diagram</legend>
            <label className="jte-schema-check">
              <input
                type="checkbox"
                checked={settings.showDetails}
                onChange={event => update({ showDetails: event.target.checked })}
              />
              <span>Details</span>
            </label>
            <label className="jte-schema-check">
              <input
                type="checkbox"
                checked={settings.placeholders}
                onChange={event => update({ placeholders: event.target.checked })}
              />
              <span>Placeholders</span>
            </label>
            <label className="jte-schema-check">
              <input
                type="checkbox"
                checked={settings.descriptions.show}
                onChange={event =>
                  update({ descriptions: { ...settings.descriptions, show: event.target.checked } })
                }
              />
              <span>Descriptions, limit width</span>
            </label>
            <label className="jte-schema-settings-row">
              <span>Limit width</span>
              <input
                type="range"
                min={120}
                max={480}
                step={10}
                value={settings.descriptions.limitWidth}
                disabled={!settings.descriptions.show}
                aria-label="Description width limit"
                onChange={event =>
                  update({ descriptions: { ...settings.descriptions, limitWidth: Number(event.target.value) } })
                }
              />
              <span className="jte-schema-settings-value">{settings.descriptions.limitWidth}px</span>
            </label>
          </fieldset>

          <fieldset className="jte-schema-settings-group">
            <legend>Profiles</legend>
            <div className="jte-schema-profile-row">
              <label className="jte-schema-inline-field">
                <span>Predefined</span>
                <select
                  className="jte-schema-select"
                  aria-label="Predefined"
                  value={preset}
                  onChange={event => setPreset(event.target.value as SchemaDisplayPresetName)}
                >
                  <option value="default">Default</option>
                  <option value="compact">Compact</option>
                  <option value="detailed">Detailed</option>
                </select>
              </label>
              <button
                type="button"
                className="jte-tool"
                onClick={() => onChange(normalizeDisplaySettings(SCHEMA_DISPLAY_PRESETS[preset]))}
              >
                Apply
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
                  Save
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
                          onError?.(`${file.name}: ${parsed.error}`);
                          return;
                        }
                        onChange(parsed.settings);
                      })
                      .catch(error => onError?.(error instanceof Error ? error.message : String(error)));
                  }}
                >
                  Load
                </button>
              )}
            </div>
          </fieldset>
        </div>
      </div>
    </div>
  );
}
