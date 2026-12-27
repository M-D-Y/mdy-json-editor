// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { defineConfig } from 'vite';

// Веб-сборка интерфейса без Electron: браузерная проверка и встраивание.
export default defineConfig({
  plugins: [],
  server: { port: 5199, strictPort: true, host: '127.0.0.1' },
});
