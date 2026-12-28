// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

// Плагин Vite: встраивает JS и CSS в HTML, чтобы страница открывалась с диска (file://)
// без сервера. Chrome блокирует ES-модули и динамические import() на file:// (CORS, origin null),
// поэтому сборка делается одним чанком (inlineDynamicImports: true) —
// конфигурация сборки задаётся в build-examples.mjs (по одной сборке на страницу).

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// favicon.ico встраивается в каждую страницу как data-URL: иконка видна,
// даже если HTML-файл открыт или передан без соседнего favicon.ico.
const FAVICON_LINK = `<link rel="icon" type="image/x-icon" href="data:image/x-icon;base64,${readFileSync(
  fileURLToPath(new URL('./favicon.ico', import.meta.url)),
).toString('base64')}" />`;

export function inlineHtmlPlugin() {
  return {
    name: 'inline-html-for-file-url',
    enforce: 'post',
    transformIndexHtml(html, ctx) {
      // Favicon добавляется после обработки HTML, чтобы Vite не переписывал ссылку на ассет.
      const favicon = FAVICON_LINK;
      if (ctx.server) {
        const headEnd = html.lastIndexOf('</head>');
        return headEnd >= 0 ? html.slice(0, headEnd) + favicon + '\n' + html.slice(headEnd) : html;
      }
      const bundle = ctx.bundle ?? {};
      const keys = Object.keys(bundle);
      const codeOf = (key) => {
        const v = bundle[key];
        if (!v) return '';
        if (v.type === 'chunk') return v.code;
        const src = v.source;
        return typeof src === 'string' ? src : Buffer.from(src).toString('utf8');
      };

      let out = html
        .replace(/<link\s+rel="stylesheet"[^>]*>/g, '')
        .replace(/<link\s+rel="modulepreload"[^>]*>/g, '')
        .replace(/<script\s+type="module"[^>]*src="[^"]*"[^>]*><\/script>/g, '');

      // Вставка — по последнему закрывающему тегу: в коде бандла могут встретиться
      // похожие строки (например,「</body>」в шаблоне), и replace() попал бы внутрь кода.
      const lastIndexOf = (s, sub) => s.lastIndexOf(sub);
      const styleBlock = keys
        .filter(k => bundle[k].type === 'asset' && /\.css$/i.test(k))
        .map(k => `<style>${codeOf(k)}</style>`)
        .join('\n');
      const headEnd = lastIndexOf(out, '</head>');
      if (headEnd >= 0) out = out.slice(0, headEnd) + styleBlock + '\n' + favicon + '\n' + out.slice(headEnd);

      // Единственный чанк (inlineDynamicImports) — его и инлайним.
      const chunks = keys.filter(k => bundle[k].type === 'chunk');
      const scriptBlock = chunks.map(k => `<script type="module">${codeOf(k)}</script>`).join('\n');
      const bodyEnd = lastIndexOf(out, '</body>');
      if (bodyEnd >= 0) out = out.slice(0, bodyEnd) + scriptBlock + '\n' + out.slice(bodyEnd);
      return out;
    },
  };
}
