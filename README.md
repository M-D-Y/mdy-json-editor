# MDY JSON Editor

A cross-platform tabular editor for JSON, JSON Schema and OpenAPI (in YAML and JSON), inspired by Altova XML Spy: the document stays text, and the table is just a convenient view over it, so edits do not disturb comments, key order or formatting.

The project comprises a core, an embeddable React field, a MUI adapter and an Electron desktop application. Library guide (Russian): [HOW-TO-USE-RU.md](docs/HOW-TO-USE-RU.md).

## Repository structure

This is an npm workspaces monorepo. Package sources are in `packages/`; examples are in `examples/`.

| Directory | Package |
|-----------|---------|
| `packages/core` | `@mdy-json-editor/core` — core |
| `packages/ui` | `@mdy-json-editor/ui` — React components |
| `packages/web-embed` | `@mdy-json-editor/web-embed` — embeddable editor |
| `packages/mui` | `@mdy-json-editor/mui` — MUI adapter |
| `packages/app` | `@mdy-json-editor/app` — desktop application |
| `examples/web` | `@mdy-json-editor/web` — web demos and language variants |

## Requirements and installation

- Node.js 23+ and npm (the version is enforced by the `engines` field in the manifests).

```bash
npm install
npm run build   # check licenses and build all packages
npm test        # test all packages, including the reference document
```

### Individual builds

| Command | Purpose |
|---------|---------|
| `npm run build:core` | Core |
| `npm run build:ui` | React components |
| `npm run build:mui` | MUI adapter |
| `npm run build:web-embed` | Embeddable editor |
| `npm run build:web` | Self-contained HTML web demo pages |
| `npm run build:app` | Desktop application |

`npm run build` starts with `npm run licenses:check`.

## Web demos

```bash
npm run dev:web
# English pages: http://127.0.0.1:5200/index.html and /mui.html
```

This is the development mode: esbuild in watch mode rebuilds the pages when source files change, and a local HTTP server serves the built HTML. The built files are updated, but the browser is not reloaded automatically — refresh the page manually.

Building the web examples updates `index.html` and `mui.html` in `examples/web/`; they can be opened from disk without a server. The `npm run dev:ui` and `npm run dev:core` commands rebuild packages on changes; the other commands are listed in `package.json`.

Build the desktop application and start Electron:

```bash
npm run build:app
npx electron packages/app/dist-electron/main.js
```

After `npm install`, the application can be started with `examples/run.cmd` (Windows) and `examples/run.sh` (Linux/macOS/Git Bash). The script builds the application if needed and launches it; the `--build` and `--no-build` flags control rebuilding.

After changing dependencies, run `npm install <package>`; then `npm run licenses:collect` updates the license texts manually. `npm run licenses:check` verifies that the texts are up to date and checks headers and license compatibility.

## License

The project is distributed under the [Apache License 2.0](LICENSE). Attribution and the list of dependencies are in [NOTICE](NOTICE), and the full license texts are in [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES).

Copyright 2026 Muratov Dmitry.
