// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// ─── Иконка проекта для кнопок поля ──────────────────────────────────────────
// Это та же готовая иконка, что лежит в packages/icon.svg (без новых рисунков).

export function AppIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 32 32" fill="none" aria-hidden="true" focusable="false">
      <rect x="1" y="1" width="30" height="30" rx="6" fill="#32127A" stroke="#7E788E" strokeWidth="1.5" />
      <text
        x="16"
        y="12.2"
        textAnchor="middle"
        fill="#FBBF24"
        stroke="#FBBF24"
        strokeWidth="0.35"
        strokeLinejoin="round"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
        fontSize="8.5"
        fontWeight="900"
        letterSpacing="-0.3"
      >
        {'{json}'}
      </text>
      <circle cx="11.5" cy="16" r="1.15" fill="#E2E8F0" />
      <circle cx="16" cy="16" r="1.15" fill="#E2E8F0" />
      <circle cx="20.5" cy="16" r="1.15" fill="#E2E8F0" />
      <text
        x="16"
        y="26.2"
        textAnchor="middle"
        fill="#38BDF8"
        stroke="#38BDF8"
        strokeWidth="0.4"
        strokeLinejoin="round"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
        fontSize="9.3"
        fontWeight="900"
        letterSpacing="0.2"
      >
        YAML
      </text>
    </svg>
  );
}
