# MDY JSON Editor — library guide

MDY JSON Editor is a React library for editing JSON, JSON Schema and OpenAPI in YAML and JSON. The document is stored as text, and table and graphical views operate on the same model. Users can edit values in the table, switch to syntax-highlighted text, or see the schema as a diagram.

This guide describes **the library capabilities and API**. Try components in the [web demo without MUI](<../examples/web/index.html>) or the [MUI demo](<../examples/web/mui.html>).

## 1. Packages for building an application, included in the library

| Package | What it provides |
|---|---|
| `@mdy-json-editor/core` | Document model `EditorModel`, `createEditor()`, edits, history, validation, schema and graph layout. Works without DOM or React. |
| `@mdy-json-editor/ui` | React components: `EmbeddedJsonField`, `JsonFieldTrigger`, `JsonFieldDialog`, `SchemaDiagram`, `CodeEditor`, `I18nProvider`. Main fields are available from the full entry point. |
| `@mdy-json-editor/ui/embedded-json-field` | Lightweight field entry point without the diagram or CodeMirror. |
| `@mdy-json-editor/ui/text` | Standalone `CodeEditor` based on CodeMirror; heavy text dependencies are not included in the main UI entry point. |
| `@mdy-json-editor/web-embed` | Lightweight React JSON editor: `EmbeddedJsonField`, `registerLocale` and `ru`/`en` dictionaries. No MUI, YAML, diagram or CodeMirror in the main entry point. |
| `@mdy-json-editor/web-embed/yaml` | Optional YAML backend and `createYamlEditor()`. |
| `@mdy-json-editor/web-embed/dialog` | `JsonFieldDialog`, `JsonFieldTrigger`, `I18nProvider`. |
| `@mdy-json-editor/web-embed/text` | `CodeEditor` and `errorMarks`; CodeMirror is installed as a separate dependency. |
| `@mdy-json-editor/mui` | `JsonTextField`, `JsonInputDialog` and integration of the MUI palette with `--jte-*` CSS variables. |

## 2. Where to see examples

The web demos are only a visual demonstration of the library API. After `npm run dev:web`, the [Russian web page](<../examples/web/index-ru.html>), [English web page](<../examples/web/index.html>), [Russian MUI example](<../examples/web/mui-ru.html>) and [English MUI example](<../examples/web/mui.html>) are available. To run them without a server, execute `npm run build:web`: the built HTML files open from disk. On the web pages the controlled field, models, YAML, CodeMirror, localization, `JsonFieldTrigger`/`JsonFieldDialog` and `SchemaDiagram` are shown as separate expandable cards; the MUI page demonstrates the adapters, `Drawer` and themes. The source of these examples is in `examples/web/src/`.

## 3. Pre-integration checks

1. Install the application dependencies and build the required packages (`npm run build:ui`, `npm run build:web-embed`, `npm run build:mui` or a full `npm run build`).
2. Import only the selected entry points and include their CSS. For YAML, load the YAML entry point before the YAML field first renders.
3. Create a field with `value`/`onChange` or with a model; check value editing, undo, an error and `readOnly` mode.
4. Add a dialog and check Apply/OK/Cancel; use `SchemaDiagram` only for JSON Schema and check editing and state persistence. For translation, set `locale`/`messages` or use `I18nProvider`.
5. For MUI, wrap components in `ThemeProvider` and switch between the light and dark themes. For a custom theme, verify the elements you care about using `--jte-*`.

## 4. Limitations and recommendations

- Keep the document in one model (`createEditor`/`createYamlEditor`) when several views need shared state, Undo/Redo history and programmatic updates. Controlled `value`/`onChange` suits a simple form with external state.
- Do not use `text` from a subscription as a parallel controlled `value` for the same field: the table works with `editor`. To change the model programmatically, call `model.setText()`, not edit a copy of the string.
- `CodeEditor` requires CodeMirror dependencies to be installed; `SchemaDiagram` is imported from the full `@mdy-json-editor/ui`, not from the main `web-embed` entry point.
- `Specified` snapshots, external schemas in the diagram and in-memory profile settings last only for the current session; use your own handlers/model for persistent storage.
- Use `ThemeProvider` for MUI; non-MUI applications continue to work with `@mdy-json-editor/ui` or `@mdy-json-editor/web-embed` without the MUI and Emotion packages.

## 5. Getting started: the main scenario

The document model is created in the core, and components display its data and apply edits to it.

```tsx
import { useState } from 'react';
import { createEditor } from '@mdy-json-editor/core';
import { EmbeddedJsonField } from '@mdy-json-editor/web-embed';
import '@mdy-json-editor/web-embed/styles.css';

export function ConfigEditor() {
  const [model] = useState(() => createEditor({ text: '{"name": "demo", "enabled": true}', defaultDepth: 0 }));
  return <EmbeddedJsonField editor={model} format="auto" label="Configuration" locale="en" />;
}
```

For a simple field with external state, the same component can be used without creating a model manually:

```tsx
const [text, setText] = useState('{"name": "demo"}');
<EmbeddedJsonField value={text} onChange={setText} label="Configuration" locale="en" />;
```

`value` is a document string, not a JavaScript object. A controlled field creates a model from `value`, reports every change through `onChange(nextText, editor)` and displays the new value on the next render. If the page passes a model through `editor`, the field uses it; `value` and `onChange` are not needed in that mode. Expanded branches and undo history belong to the model in both cases, but a controlled field does not preserve them across component unmount. Use a model for a long-lived field.

### 5.1. Table editing

`EmbeddedJsonField` displays the document as a tree table and applies minimal edits to the source text. This preserves comments and formatting where the format supports them, as well as the order of untouched fields. Supported:

- editing values, keys and types in cells; `Enter`/`F2` start editing, `Tab` moves to the neighboring field, `Delete` deletes, `Insert` adds;
- expanding and collapsing nodes, `Expand all`/`Collapse all`, moving items and compact value previews;
- `Undo`/`Redo`, error messages with a position, and refusal to replace text with syntactically invalid content;
- controls and modes: `readOnly` permits viewing but forbids edits; `disabled` disables the field; `error`/`helperText` show form state; `maxHeight`, `defaultDepth`, `columns` control sizing and presentation;
- external validation against `schema`, callbacks `onBlur`, `onError`, `onActiveChange`, `onShowText`, `textViewRef`, and options `hideUndoRedo`, `hideExpandCollapse`.

`format="auto"` detects the format using registered backends; `format="json"`/`"yaml"` selects it explicitly. For `schema`, pass a JSON/YAML string or an object; data and syntax errors are shown with their position. `defaultDepth={0}` leaves the tree collapsed. `confirm` lets you replace the default confirmation prompt when a deletion or type change would lose data. `readOnly` forbids editing rather than removing data; `disabled` makes the field unavailable for interaction.

### 5.2. Model, edits and page integration

The `EditorModel` holds the document text, node state and history. Create it with `createEditor({ text, format, schema, defaultDepth, yamlParser })`. The model has `text`, `valid`, `subscribe(listener)` for reacting to changes and `setText(nextText, options)` for programmatic text replacement. `setText` updates the document from outside. `{ record: false }` changes the text without adding an undo step. `subscribe()` returns an unsubscribe function; call it on unmount or when switching models. Because the table, text view and diagram use the same model, Undo/Redo and view coordination are shared.

If you also need to display the source text, you can read `editor.text` from a subscription. Keep that in a separate app `useState`, not as a property of `EmbeddedJsonField` — passing such a `useState` back into the field as controlled `value` creates a second state channel. To work with the model, pass `editor` itself.

## 6. Modal dialogs and trigger fields

### 6.1. `JsonFieldDialog`

```tsx
import { JsonFieldDialog } from '@mdy-json-editor/web-embed/dialog';
import '@mdy-json-editor/web-embed/styles.css';

<JsonFieldDialog
  open={open}
  value={text}
  onChange={setText}
  onClose={() => setOpen(false)}
  title="Edit configuration"
/>;
```

The dialog accepts `open`, `value`, `onChange`, `onClose` and optional `title`, `width`, `height`. On open, it creates a temporary model from the current `value`. The “Apply” button passes the changed text back and leaves the dialog open; “OK” saves and closes; “Cancel”, `Esc` and clicking the backdrop close without saving. While the document is invalid, Apply and OK are disabled. In `readOnly` mode only closing is available. On close, focus returns to the element that opened the dialog; `Tab` stays inside the dialog. `autoDark` enables following the system dark theme. Other field properties such as `allowTextToggle`, `textRenderer` and `locale` can be passed to the dialog as embedded-editor settings.

### 6.2. `JsonFieldTrigger`

```tsx
import { JsonFieldTrigger } from '@mdy-json-editor/web-embed/dialog';

<JsonFieldTrigger
  value={text}
  onChange={setText}
  label="Configuration"
  mode="dialog"
  title="Edit configuration"
  readOnly={readOnly}
/>;
```

`JsonFieldTrigger` is a one-line summary or a button for opening the editor. The line shows the format and line count (for example, `JSON · lines: 1342`). `mode="inline"` expands the table below the line, `mode="dialog"` opens it in a modal window. The component accepts `value`, `onChange`, `label`, `mode`, `title`, `width`, `height`, `readOnly`, `disabled`, `buttonLabel`, `editor`, `fieldProps`, `textViewRef`, `className`. Use `fieldProps` for the nested `EmbeddedJsonField`, including `defaultDepth`, `locale` and so on. If `fieldProps` sets `format="yaml"`, the YAML backend must still be registered beforehand. A `ref` exposes `open()` and `close()` for programmatic control. In a MUI application, this component can be used alongside MUI fields.

## 7. YAML and other text formats

YAML is supplied as a separate entry point. **Import/register it before the YAML field first renders.** Without the YAML import, `format="auto"` parses content as JSON.

```ts
import { createYamlEditor } from '@mdy-json-editor/web-embed/yaml';
import { EmbeddedJsonField } from '@mdy-json-editor/web-embed';

const yamlModel = createYamlEditor({ text: 'name: demo\n', defaultDepth: 0 });
<EmbeddedJsonField editor={yamlModel} format="yaml" />;
```

The same import also registers YAML as a side effect for `createEditor` and `EmbeddedJsonField`. Alternatively, set `format="yaml"` on a controlled field:

```tsx
import '@mdy-json-editor/web-embed/yaml';

<EmbeddedJsonField value={yamlText} onChange={setYamlText} format="yaml" />;
```

`createYamlEditor()` returns the same `EditorModel` document model as `createEditor()`, including `text`, `subscribe()` and `setText()`, but with YAML support. Edits preserve YAML backend comments/indentation. YAML aliases and `<<` merge keys should be treated as view-only in this version, not as a promise that they survive any edit.

JSONC/JSON comments and key order are supported by the JSON backend. For a custom syntax backend, pass `yamlParser` in the field/model props; fast alternative YAML parsers are not available as a separate user setting in this version.

## 8. Text editor: `CodeEditor`

```tsx
import { CodeEditor } from '@mdy-json-editor/web-embed/text';
import '@mdy-json-editor/web-embed/styles.css';

<CodeEditor editor={model} readOnly={readOnly} debounceMs={200} ariaLabel="Document source" />;
```

`CodeEditor` works with an `EditorModel`, not a `value` string. It offers syntax-highlighted JSON/YAML text editing, line numbers, code folding and error marks. Props: `editor`, `readOnly`, `debounceMs`, `className`, `ariaLabel`. `debounceMs` sets the delay after input before text is sent to the model. The component is a separate entry point: its CodeMirror dependencies must be installed in the application and are not part of the main `web-embed` entry.

Inside `EmbeddedJsonField`, you can enable switching to a built-in text view: `allowTextToggle` with `textRenderer={editor => <CodeEditor editor={editor} />}`. This is an embedded view mode, not a required separate field. For simple viewing, `CodeEditor` supports `readOnly`; editing needs the same model as the table. The text view is available in the UI/MUI field and dialog when its props are passed to those components.

## 9. Localization

The default language is Russian, regardless of the browser language. Individual labels can be translated on a single component by passing `locale` and `messages`, either fully or partially.

```tsx
<EmbeddedJsonField
  value={text}
  onChange={setText}
  locale="de"
  messages={{ de: { 'field.documentType': 'Dokumenttyp' } }}
/>;
```

`locale` is the language code (a string), `messages` is a partial dictionary for that language. Missing keys fall back to the Russian dictionary. To apply it to the whole component tree, wrap it in `I18nProvider` (main UI export or `/web-embed/dialog`):

```tsx
import { en, registerLocale } from '@mdy-json-editor/web-embed';
import { I18nProvider } from '@mdy-json-editor/web-embed/dialog';

registerLocale('fr', { ...en, 'field.documentType': 'Type de document' });
<I18nProvider locale="fr">
  <EmbeddedJsonField value={text} onChange={setText} />
</I18nProvider>;
```

`registerLocale(code, messages)` registers a full dictionary in the registry; call it before rendering the corresponding fields. `messages` and `locale` are React props, not JSON document fields. The provider does not translate document values or JSON/JSON Schema keys: it covers component labels, buttons, tooltips, errors and accessible names. `I18nProvider` also accepts `fallback` as the base dictionary.

## 10. JSON Schema design: `SchemaDiagram`

`SchemaDiagram` is part of `@mdy-json-editor/ui`; the main `web-embed` entry does not include the diagram. It renders JSON Schema as Design View and edits it through the same model:

```tsx
import { useState } from 'react';
import { DEFAULT_SCHEMA_DISPLAY, createEditor, normalizeDisplaySettings } from '@mdy-json-editor/core';
import { SchemaDiagram } from '@mdy-json-editor/ui';

export function SchemaDesignView({ schemaJson }: { schemaJson: string }) {
  const [editor] = useState(() => createEditor({ text: schemaJson }));
  const [settings, setSettings] = useState(() => normalizeDisplaySettings(DEFAULT_SCHEMA_DISPLAY));
  return <SchemaDiagram editor={editor} height="640px" settings={settings} onSettingsChange={setSettings} />;
}
```

Main capabilities:

- schema graph with node cards and connections, a field/structure tree, types, constraints, descriptions and default values;
- selected-node inspector: change type, `title`/`description`, `required`/occurrence, constraints, `enum`, `examples`, `const`, `allOf`/`anyOf`/`oneOf` compositions, add properties and `items`, delete and rename;
- `Specified` on a property or definition controls inclusion in JSON: clearing it removes the item from the document, keeps its settings in a snapshot for the current session and shows an inactive card; restoring the flag brings the item back. The snapshot is not written to the file and does not survive a page reload;
- switching JSON Schema version (`draft-07`, `2019-09`, `2020-12`), Tree/Table modes, loading and refreshing external JSON/YAML schemas for `$ref`;
- settings for sizes/spacing, detail/description/placeholder display, and `Default`/`Compact`/`Detailed` profiles;
- panning, zoom, Fit to screen, search and SVG export.

The component takes the `editor` model and `height`; appearance and file actions are wired through props: `settings` and `onSettingsChange` for controlled settings, `onLoadProfile`/`onSaveProfile` (profile JSON), `onAddExternalSchema`/`onRefreshExternalSchema` (external JSON/YAML), `onShowText` (jump to a position), `onExportSvg`, `onError`, `readOnly`, `locale`, `messages`. These handlers are implemented by the application: the library does not open file dialogs itself. For JSON Schema in a supported version, edits go into the model; OpenAPI and unsupported versions are view-only, and the user can select a supported version. Layout and graph are also available in the core through `buildSchemaGraph`/`layoutSchemaGraph` for custom visualizations.

## 11. MUI adapter

The `@mdy-json-editor/mui` package provides MUI wrappers and should be used inside the application's `ThemeProvider`. MUI and Emotion do not become required for the non-MUI version of the library.

```tsx
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { JsonTextField, JsonInputDialog } from '@mdy-json-editor/mui';

const theme = createTheme({ palette: { mode: 'light' } });
<ThemeProvider theme={theme}>
  <JsonTextField label="Configuration" value={text} onChange={setText} size="small" />
  <JsonInputDialog value={text} onChange={setText} buttonLabel="Open configuration dialog" />
</ThemeProvider>;
```

**`JsonTextField`** looks like a `TextField`: a one-line format/line-count summary and a button inside the field open the table editor in a dialog. It accepts `value`, `onChange`, `label`, `helperText`, `error`, `readOnly`, `disabled`, `required`, `onBlur`, `dialogTitle`, `size`, `fullWidth`, `className`, as well as `editor` and field props. In `readOnly` mode only viewing is available. **`JsonInputDialog`** is a standalone button for `JsonFieldDialog`; it accepts `value`, `onChange`, `title`, `buttonLabel`, `viewButtonLabel`, `variant`, `size`, `disabled`, `readOnly` and the remaining dialog props. Dialog buttons work the same: Apply saves and leaves the dialog open, OK saves and closes, Cancel/Esc cancels. **`useJteThemeVars()` / `themeVars(theme)`** pass the MUI theme to `--jte-*` CSS variables.

For an inline-editor field, use `JsonFieldTrigger` from `@mdy-json-editor/ui` or `@mdy-json-editor/web-embed/dialog`: the button opens the table below the field in the same way. `JsonTextField` can be placed inside a `Drawer` and work with the same state as the other fields. Switching `mode` in the MUI theme changes the control palette; read-only mode blocks edits. The application manages dialog open state, editing and drawer placement.

## 12. Themes, styles and embedding

Include the styles once: `@mdy-json-editor/web-embed/styles.css` for web-embed (dialog/trigger styles are included there), or `@mdy-json-editor/ui/styles.css` for UI. Built-in themes: `@mdy-json-editor/web-embed/styles/light.css` and `/styles/dark.css` (equivalents exist in UI). The default is light. Apply a theme with the container attribute `data-jte-theme="light"` or `"dark"`; dark can also be set with the `jte-theme-dark` class.

```tsx
<div data-jte-theme="dark">
  <EmbeddedJsonField editor={model} />
</div>
```

For a custom theme, override the CSS variables `--jte-fg`, `--jte-bg`, `--jte-border`, `--jte-accent`, `--jte-on-accent`, `--jte-head-bg`, `--jte-hover`, `--jte-active` and related variables on the container. Fields, tables, dialogs, syntax highlighting and the diagram use these variables instead of hardcoded colors. On the embedded field, `autoDark` enables following the system color scheme; without it, the system dark theme is not selected automatically. When embedding the library in a regular web page, use `@mdy-json-editor/web-embed` (minimum dependencies), `@mdy-json-editor/ui/embedded-json-field` (field without diagram or CodeMirror) or the full `@mdy-json-editor/ui` with the diagram. YAML, dialog and CodeMirror in web-embed are connected through separate entry points.
