// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@mdy-json-editor/ui/styles.css';
import '@mdy-json-editor/ui/styles/light.css';
import '@mdy-json-editor/ui/styles/dark.css';
import './styles.css';
import App from './App';

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App lang="ru" />
    </StrictMode>,
  );
}
