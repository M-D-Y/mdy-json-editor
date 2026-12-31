// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

// Модули-ассеты: esbuild инлайнит их как data-URL (loader dataurl).
declare module '*.png' {
  const src: string;
  export default src;
}
declare module '*.svg' {
  const src: string;
  export default src;
}
declare module '*.ico' {
  const src: string;
  export default src;
}

// Vite-style raw text import, kept for compatibility with test-data documents.
declare module '*?raw' {
  const content: string;
  export default content;
}
