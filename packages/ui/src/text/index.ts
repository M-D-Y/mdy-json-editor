// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// Отдельный entry `@mdy-json-editor/ui/text`: CodeMirror грузится лениво и не попадает в основной бандл.
export { CodeEditor, errorMarks, type CodeEditorProps, type CodeEditorHandle, type MarkRange } from './CodeEditor.js';
export type { TextViewHandle } from '../textView.js';
