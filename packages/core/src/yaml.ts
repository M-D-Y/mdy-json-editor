// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

// Opt-in YAML backend for createEditor; without this entry only JSON is loaded.
import { parse as parseYaml } from 'yaml';
import { YamlBackend } from './document/yamlBackend.js';
import { registerYamlBackend } from './editor/editor.js';
registerYamlBackend({ create: () => new YamlBackend(), parseSchema: text => parseYaml(text) });
export {};
