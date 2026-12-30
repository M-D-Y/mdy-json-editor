// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

// Opt-in YAML support: importing this entry registers YAML for createEditor and EmbeddedJsonField.
import '@mdy-json-editor/core/yaml';
export { createEditor as createYamlEditor, type EditorOptions, type EditorModel } from '@mdy-json-editor/core';
