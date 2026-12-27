// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// Диалог настроек (§9): выбор YAML-парсера; быстрый вариант в MVP заблокирован (§4.4).
import { useEffect, useState } from 'react';

export type YamlParserChoice = 'yaml' | 'ast';

export interface SettingsDialogProps {
  open: boolean;
  value: YamlParserChoice;
  onSave: (value: YamlParserChoice) => void;
  onClose: () => void;
}

/** Диалог настроек: «YAML parser» — yaml (по умолчанию) или быстрый парсер (заблокирован). */
export function SettingsDialog({ open, value, onSave, onClose }: SettingsDialogProps) {
  const [choice, setChoice] = useState<YamlParserChoice>(value);
  useEffect(() => {
    if (open) setChoice(value);
  }, [open, value]);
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
          Settings
        </h2>
        <fieldset className="settings-group">
          <legend>YAML parser</legend>
          <label className="settings-option">
            <input
              type="radio"
              name="yaml-parser"
              value="yaml"
              checked={choice === 'yaml'}
              onChange={() => setChoice('yaml')}
            />
            <span>
              <strong>yaml</strong> — default, keeps comments and formatting
            </span>
          </label>
          <label className="settings-option settings-disabled" title="Not available in this version">
            <input type="radio" name="yaml-parser" value="ast" disabled checked={false} onChange={() => undefined} />
            <span>
              <strong>Fast parser</strong> — not available in this version
            </span>
          </label>
          <p className="settings-note">The fast parser will be added after the MVP; the setting will work without changes.</p>
        </fieldset>
        <div className="settings-foot">
          <button type="button" className="tool" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="tool tool-primary" onClick={() => onSave(choice)}>
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
