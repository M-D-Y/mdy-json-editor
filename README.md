# MDY JSON Editor

Кроссплатформенный табличный редактор JSON, JSON Schema и OpenAPI (в YAML и JSON) по мотивам Altova XML Spy: документ остаётся текстом, а таблица — лишь удобный вид над ним, поэтому правки не портят комментарии, порядок ключей и форматирование.

Проект состоит из ядра, встраиваемого React-поля, адаптера для MUI и настольного приложения на Electron.

## Возможности

**Таблица — проекция над текстом.** Документ открывается как дерево-таблица с разворачиванием узлов, подсветкой текущей строки и виртуализацией прокрутки. Значения, ключи и типы редактируются прямо в ячейках; нетронутые части файла, комментарии и форматирование сохраняются байт-в-байт. Есть undo/redo, добавление, удаление и перемещение узлов, сообщения об ошибках с позицией и переходом к ней.

**Навигация и клавиатура.** Enter или F2 — правка, Delete — удалить, Insert — добавить, Alt+↑/↓ — переместить, стрелки — переход по дереву, Tab — соседняя колонка. Переключение вида **Grid | Text | Split | Diagram**: таблица, текст (CodeMirror 6 с подсветкой, номерами строк, сворачиванием кода и подчёркиванием ошибок), оба рядом или диаграмма схемы; история отмены общая.

**Массив объектов в виде таблицы.** Узел-массив переключается между списком и таблицей: строка — элемент, колонка — ключ. Ячейки редактируются на месте, отсутствующее поле добавляется вводом; вложенный объект или массив разворачивается деревом под строкой. Показываются первые 100 элементов, остальные — по кнопке.

**Схемы и Required.** Schema walker распознаёт схемы в JSON Schema и OpenAPI: корневые и вложенные (`properties`, `items`, `allOf`/`anyOf`/`oneOf`, `$defs`, `components.schemas`, ответы, параметры), включая Swagger 2.0. У свойств схемы видны и правятся **Required** (галочка добавляет и убирает имя в `required[]` родителя), **Format**, **Enum** и **Default**; Type показывает `type` схемы или `$ref`, локальные ссылки разрешаются переходом.

**Диаграмма схемы (Design View).** Для документа JSON Schema доступен вид **Diagram**: свойства показываются карточками, объекты и массивы — контейнерами с кардинальностью (`[0]`, `[0]+`, `items <= 1`), ограничения (`unique`, `minItems`, `maxItems`, `pattern`) — в подписи и карточке, `enum` и `default` — на карточке. Поток идёт слева направо, связи ортогональные; `$ref` разрешается, а циклическая ссылка показывается пунктирным ref-узлом без зависания. В Design View можно менять тип, обязательность (`Occurrence`), ограничения, фасеты (`enum`, `examples`, `const`, `allOf`/`anyOf`/`oneOf`), `Type`, `Default` и другие поля инспектора, добавлять свойства и `items` через плейсхолдеры **Add Property** / **Add Items**, удалять и переименовывать элементы. Снятие **Specified** убирает свойство или определение из JSON, оставляя неактивную карточку-снимок в сессии до возврата. **Overview** показывает `definitions`, `resourceDefinitions` и **External Schemas** (подключение JSON/YAML-файла, разрешение внешних `$ref`, повторное чтение), а также переключает версию стандарта (`draft-07`, `2019-09`, `2020-12`) и режим Tree/Table. **Settings** настраивает ширины блоков, отступы `Parent/Child` и `Child/Child`, показ деталей, плейсхолдеров и описаний с переносом, а также профили **Default/Compact/Detailed** и `Load`/`Save`. Есть pan/zoom, **Fit to screen**, поиск, подсветка связей, экспорт SVG, Undo/Redo через общую историю и блокировка перехода в Diagram при синтаксических ошибках с указанием строки и столбца. Для OpenAPI диаграмма остаётся просмотром. Раскладка и граф строятся в ядре (`buildSchemaGraph`, `layoutSchemaGraph`), рендер — на SVG без внешних библиотек.

**Валидация.** Ошибки синтаксиса, проверка схемы по метасхеме (draft 07 / 2019-09 / 2020-12), обязательная структура OpenAPI (`info`, `paths`, методы, `responses`) и данные по внешней схеме. Ошибки показываются с позицией.

**Темы.** Светлая по умолчанию, тёмная и собственные: тема задаётся атрибутом `data-jte-theme` на контейнере, все цвета — переменные `--jte-*`, системная тёмная включается только опцией `autoDark`. Готовые пресеты — `styles/light.css` и `styles/dark.css`.

**MUI-адаптер.** `JsonTextField` выглядит как `TextField` темы приложения и открывает редактор в диалоге; `JsonInputDialog` — кнопка, открывающая то же окно. MUI и Emotion — необязательные peer-зависимости: без MUI библиотека работает полностью.

**Модальное окно поля.** `JsonFieldDialog` — то же поле на весь экран: Cancel / Apply / OK, при ошибках Apply и OK заблокированы, в режиме просмотра остаётся только Close; фокус возвращается на открывший элемент, Tab не выходит за пределы окна.

**Настольное приложение.** Меню File / Edit / View / Help с аксессорами, тулбар, открытие и сохранение файлов, перетаскивание файла на окно, запрос при закрытии с несохранёнными изменениями, настройки (выбор YAML-парсера; быстрый парсер показан заблокированным) и сборка установщика Windows.

## Архитектура

Монорепозиторий на npm workspaces: `node_modules` и `package-lock.json` одни, в корне, но каждый пакет ставится и собирается отдельно.

| Пакет | Назначение |
|-------|------------|
| `packages/core` | `@mdy-json-editor/core` — модель документа, разбор, правки, история, schema walker, валидация; без DOM и Node.js |
| `packages/ui` | `@mdy-json-editor/ui` — React-поле `EmbeddedJsonField`, `TreeTable`, `JsonFieldDialog`, текстовый вид `./text`; peer: `react` >= 18 |
| `packages/web-embed` | `@mdy-json-editor/web-embed` — лёгкое JSON-поле `EmbeddedJsonField` для сторонних React/Vite-приложений; opt-in YAML, dialog, text и стили |
| `packages/mui` | `@mdy-json-editor/mui` — адаптер к MUI: `JsonTextField`, `JsonInputDialog`, подстановка темы |
| `packages/app` | `@mdy-json-editor/app` — приложение на Electron |
| `examples/web` | `@mdy-json-editor/web` — примеры встраивания в веб-страницу |

### Как устроено

- **Источник истины — текст документа.** Узел хранит диапазон в тексте; правка из таблицы меняет только нужный диапазон, затем документ разбирается заново, а таблица перестраивается.
- **JSON/JSONC** разбирает `jsonc-parser` (сохраняет комментарии, отступы, порядок), **YAML** — `yaml` v2 (сохраняет комментарии, якоря, стиль). Алиасы YAML и ключи слияния `<<` — только для чтения.
- **Два backend-а** за общим интерфейсом; правка проверяется повторным разбором, поэтому невалидный документ не может появиться.
- **Ядро без DOM и Node.js**, поле знает только текст документа — ни файлов, ни окна, ни Electron.
- **Сборка** — ESM + `.d.ts`; CodeMirror и MUI вынесены в отдельные точки входа и не попадают в основной бандл `ui`.

## Требования

- Node.js 20+ и npm.

## Запуск демо

Пример встраивания в браузере:

```bash
npm run dev:web
```

Откроются две страницы:

- `http://127.0.0.1:5200/` — русская страница без MUI; `http://127.0.0.1:5200/index-en.html` — её английская версия с тем же набором вариантов: основной вход `@mdy-json-editor/web-embed`, opt-in `/yaml`, `/dialog`, `/text`, locale/messages, `@mdy-json-editor/ui/embedded-json-field`, полный `@mdy-json-editor/ui` с диаграммой; каждый вариант подписан на странице, при загрузке секции, примеры и вложенные поля свёрнуты и раскрываются по клику, у каждой плашки — описание и миниатюра реального примера (клик по миниатюре открывает скриншот крупно); под каждым демо-полем JSON-редактора — readonly textarea высотой с поле с обрезанным JSON;
- `http://127.0.0.1:5200/mui.html` — русский пример в MUI-приложении; `http://127.0.0.1:5200/mui-en.html` — английский пример: `JsonTextField`, `JsonInputDialog`, поле в `Drawer`, переключение светлой и тёмной темы; поля, диалоги и Drawer также стартуют свёрнутыми или закрытыми.

### Демо без сервера

Сборка обновляет **два самодостаточных HTML-файла** прямо в `examples/web/`: JavaScript, стили
и код страницы встроены внутрь, поэтому их можно открыть с диска двойным кликом — сервер не нужен,
и их можно передать одним файлом (`favicon.ico` встроен в страницу как data-URL):

```bash
npm run build            # собирает библиотеки, web-демо и настольное приложение
# или только web-демо:
npm run build:core && npm run build:ui && npm run build:web
```

Затем откройте в браузере:

- `examples/web/index.html` и `examples/web/index-en.html` — поле без MUI: русская и английская версии (темы, диалог);
- `examples/web/mui.html` и `examples/web/mui-en.html` — MUI-примеры на русском и английском.

Подробнее: браузеры (Chrome, Edge) блокируют ES-модули и `import()` на `file://` из-за CORS
(origin `null`), поэтому сборка делает по одной странице с одним чанком (`inlineDynamicImports`)
и встраивает код и стили в HTML — внешних запросов нет. Исходные шаблоны лежат в
`examples/web/templates/`; `dist` не используется и не публикуется. В dev-режиме (`npm run dev:web`)
сервер отдаёт шаблоны по тем же адресам.

Настольное приложение:

```bash
npm run build
npx electron packages/app/dist-electron/main.js
```

(бинарник Electron берётся из `%LOCALAPPDATA%\electron\Cache`; установочный скрипт npm по умолчанию не запускается).

При запуске в Electron приложение открывает эталонный документ `test-data/test-JSON.json`; `test-data/test-SCHEMA.json` и повторно оба файла доступны в меню File → Open sample. В собранное приложение папка `test-data` включается в ресурсы. В браузере без preload (и в тестах без Electron API) показывается встроенный демо-пример.

Ярлыки для запуска без ручной сборки — в папке `examples/`:

- **Windows:** `examples\run.cmd` — показывает прогресс из пяти шагов (проверка окружения → нужна ли сборка → сборка библиотек → сборка приложения → запуск), собирает проект только если нет `dist`/`dist-electron` или исходники новее сборки, затем запускает приложение. Ключи: `--build` (пересобрать всегда), `--no-build` (не собирать). При ошибке выводит её и причину, а в интерактивном окне ждёт нажатия клавиши.
- **Linux/macOS/Git Bash:** `examples/run.sh` с теми же шагами и ключами; ждёт закрытия окна приложения.

Скрипт ожидает, что зависимости уже установлены (`npm install` в корне).

Весь пример целиком: `npm run build:core && npm run build:ui && cd packages/app && npx vite --config vite.web.config.ts` — приложение в браузере без Electron.

### Сборка установщика

```bash
cd packages/app && npx electron-builder --win
```

Публикация на GitHub Releases: `cd packages/app && npx electron-builder --win --publish always` (нужен `GH_TOKEN` с правом `contents: write`; конфиг — в `packages/app/electron-builder.yml`). Обычная сборка создаёт файлы в корневой папке `release/` (она в `.gitignore`): `MDY JSON Editor-<версия>-x64-setup.exe` (NSIS) и `…-portable.exe`. Если `%LOCALAPPDATA%\electron-builder\Cache` недоступна для записи, задайте `ELECTRON_BUILDER_CACHE` и `ELECTRON_CACHE` на доступный путь.

## Сборка библиотек

```bash
npm install
npm run build   # проверка лицензий → core → ui → mui → web → app
npm test        # тесты: ядро, интерфейс, MUI-адаптер, приложение
```

- `build:core` — `tsc` (ESM и `.d.ts`);
- `build:ui` — ESM-бандлы `dist/index.js` и `dist/text/index.js` (CodeMirror — только во втором) и проверка, что в основной бандл не попали CodeMirror или модули Node/Electron;
- `build:mui` — бандл адаптера; MUI, Emotion и пакеты репозитория остаются внешними;
- `build:web-embed` — сборка фасада `web-embed`; `build:web` — сборка примера; `build:app` — сборка приложения.

`build` начинается с `npm run licenses:check`: он проверяет, что `THIRD_PARTY_LICENSES` актуален, заголовки лицензий стоят во всех исходниках и у зависимостей нет запрещённых лицензий.

### Добавили или обновили зависимость

```bash
npm install <пакет>             # или npm install после правки package.json
npm run licenses:collect        # пересобрать THIRD_PARTY_LICENSES из node_modules
npm run build                   # проверка лицензий и полная сборка
```

`licenses:collect` запускается вручную: файл с текстами лицензий попадает в коммит, поэтому сборка не переписывает его сама, а падает с подсказкой, пока он не обновлён. Если у новой зависимости лицензия не входит в разрешённые, `npm run licenses:check` назовёт пакет и лицензию и подскажет, где добавить её в список (`scripts/collect-licenses.mjs` и `--onlyAllow` в `package.json`).

## Как использовать библиотеку

### Встраивание без MUI

```tsx
import { EmbeddedJsonField } from '@mdy-json-editor/ui';
import '@mdy-json-editor/ui/styles.css';

<EmbeddedJsonField value={text} onChange={setText} format="auto" label="Config" />;
```

Управляемое поле: текст хранится в состоянии приложения. Неуправляемый режим — модель снаружи, развёрнутость и история живут в ней:

```tsx
import { createEditor } from '@mdy-json-editor/core';
import { EmbeddedJsonField } from '@mdy-json-editor/ui';

const editor = createEditor({ text, format: 'auto', schema });
<EmbeddedJsonField editor={editor} maxHeight={420} />;
```

Модальное окно — то же поле на весь экран:

```tsx
import { JsonFieldDialog } from '@mdy-json-editor/ui';

<JsonFieldDialog open={open} value={text} onChange={setText} onClose={() => setOpen(false)} title="Edit config" />;
```

Пропсы поля: `value`, `onChange`, `onBlur`, `format`, `yamlParser`, `schema`, `label`, `error`, `helperText`, `disabled`, `readOnly`, `required`, `maxHeight`, `defaultDepth`, `allowTextToggle`, `autoDark`, `locale`, `messages`.

### Встраивание в стороннее веб-приложение

Пакет `@mdy-json-editor/web-embed` (публикация в npm не выполняется) даёт минимальное управляющееся React-поле:

```tsx
import { EmbeddedJsonField } from '@mdy-json-editor/web-embed';
import '@mdy-json-editor/web-embed/styles.css';
<EmbeddedJsonField value={text} onChange={setText} label="Config" locale="en" />
```

Основной вход — только JSON, без MUI, CodeMirror и диаграмм. Opt-in: `@mdy-json-editor/web-embed/yaml` (YAML-бэкенд), `@mdy-json-editor/web-embed/dialog` (диалог и триггер), `@mdy-json-editor/web-embed/text` (CodeMirror, peer-зависимости). У `@mdy-json-editor/ui` для этого добавлен `@mdy-json-editor/ui/embedded-json-field`. Подробности и замеры — в [README пакета](packages/web-embed/README.md).

### Встраивание в MUI-приложение

```tsx
import { JsonTextField } from '@mdy-json-editor/mui';

<JsonTextField label="Config" value={text} onChange={setText} size="small" />;
```

MUI и Emotion ставит приложение; у пакета они необязательные peer-зависимости. Поле следует теме приложения (светлая, тёмная, своя палитра) — переменные `--jte-*` заполняются из `theme.vars`.

### Языки интерфейса (i18n)

Язык интерфейса по умолчанию — русский, независимо от языка системы. Английский включается пропом `locale="en"` у поля, диалога и диаграммы:

```tsx
<EmbeddedJsonField value={text} onChange={setText} locale="en" />
<SchemaDiagram editor={editor} locale="en" />
```

Новый язык подключается словарём без правки компонентов — пропом `messages` (недостающие ключи берутся из русского) или через `I18nProvider` / `registerLocale` для дерева приложения:

```tsx
const de = { 'common.apply': 'Anwenden', 'field.documentType': 'Dokumenttyp' };
<EmbeddedJsonField value={text} locale="de" messages={{ de }} />;

import { I18nProvider, registerLocale, getLocaleMessages, en } from '@mdy-json-editor/ui';
registerLocale('de', { ...en, 'common.apply': 'Anwenden' });
<I18nProvider locale="de"><EmbeddedJsonField value={text} /></I18nProvider>;
```

Переводятся подписи, кнопки, колонки, подсказки, `aria-label`/`title`/`placeholder`, ошибки правок (коды ядра `EditResult.code` переводятся через словарь), диалоги, меню и тулбар. Не переводятся ключи и значения документа, `JSON`/`YAML`, типы JSON Schema и сообщения парсеров. В приложении язык выбирается в «Настройки → Язык» и хранится в `settings.json` (`language`: `ru` или `en`); меню и нативные диалоги Electron читают словари из `locales/<код>.json`. Словари для добавления языка — в `packages/ui/src/locales` (`ru.ts` — эталонный набор ключей, `en.ts` — пример перевода; JSON-копии для main-процесса — в `packages/ui/locales`).

### Своя тема

По умолчанию тема светлая. Тема задаётся атрибутом на контейнере:

```tsx
<div data-jte-theme="dark">…</div>   {/* или "light", или своё имя */}
```

Своя тема — это свой CSS с переменными `--jte-*` (пример — `packages/ui/src/styles/dark.css`). Системная тёмная тема включается только опцией `autoDark` у поля. Готовые пресеты:

```tsx
import '@mdy-json-editor/ui/styles/light.css';
import '@mdy-json-editor/ui/styles/dark.css';
```

### Текстовый вид

CodeMirror живёт в отдельном entry и грузится лениво:

```tsx
import { CodeEditor } from '@mdy-json-editor/ui/text';

<CodeEditor editor={editor} />;
```

### Диаграмма схемы

Компонент доступен для документов-схем; для обычных данных показывает пояснение:

```tsx
import { SchemaDiagram } from '@mdy-json-editor/ui';

<SchemaDiagram
  editor={editor}
  onShowText={path => console.log('show in text', path)}
  onExportSvg={svg => download('schema.svg', svg)}
  onAddExternalSchema={async () => pickJsonOrYamlFile()}
  onRefreshExternalSchema={async (name, path) => readExternal(path)}
/>;
```

Граф и раскладка — чистые функции ядра, их можно использовать без React:

```ts
import { buildSchemaGraph, layoutSchemaGraph } from '@mdy-json-editor/core';

const graph = buildSchemaGraph(editor.getRows()[0] ?? null, editor.documentKind.kind);
const layout = layoutSchemaGraph(graph, { collapsed: new Set() });
```

Необязательные колбэки файловых операций (`onLoadProfile`, `onSaveProfile`, `onAddExternalSchema`, `onRefreshExternalSchema`) позволяют встроить диалоги приложения: в настольной версии используются существующие `openFile`/`saveFileAs`/`readFile`, в веб-демо — скрытый `input[type=file]` и скачивание JSON. Настройки отображения можно передать контролируемо (`settings` + `onSettingsChange`), чтобы они сохранялись при переключении видов. Внешние схемы и снимки **Specified** живут только в текущей сессии и в документ не записываются. Редактирование доступно для `json-schema` с версией `draft-07`, `2019-09` или `2020-12`; OpenAPI и неподдерживаемые версии показываются только для просмотра (для неподдерживаемой версии достаточно выбрать поддерживаемую в Overview).

### Эталонный документ

`test-data/test-JSON.json` — реальный справочник магазина (массив из 10 объектов, около 1000 строк после разворота). На нём выполняется отдельный прогон `npm run test:reference`: разбор без ошибок, состав корня, полный разворот, правка с отменой и время разбора. Прогон запускается последним в `npm test`; при замене эталона обновите ожидания в `packages/core/src/__tests__/reference.test.ts`.

## Скрипты

| Команда | Описание |
|---------|----------|
| `npm run build:core` / `build:ui` / `build:mui` / `build:web` / `build:app` | Сборка пакетов по отдельности |
| `npm run build` | Проверка лицензий и полная сборка (core → ui → mui → web → app) |
| `npm run test:core` / `test:ui` / `test:mui` / `test:app` / `test` | Тесты ядра, интерфейса, MUI-адаптера, приложения, все |
| `npm run test:reference` | Эталонный прогон на `test-data/test-JSON.json` (входит в `test` последним) |
| `npm run dev:core` / `dev:ui` | Пересборка пакетов при изменениях |
| `npm run dev:web` | Пример встраивания в браузере (`http://127.0.0.1:5200`) |
| `npm run licenses:collect` | Пересобрать `THIRD_PARTY_LICENSES` из `node_modules` |
| `npm run licenses:check` | Проверить `THIRD_PARTY_LICENSES`, заголовки лицензий и допустимость лицензий зависимостей (входит в `build`) |
| `npm run licenses:headers` | Проставить заголовки лицензии в новых исходных файлах |

## Что ещё не работает

Вынесено в отдельные пакеты доработок (папка `TODO/`):

- **`i18n`** — базовые языки интерфейса и сообщений готовы: русский по умолчанию, английский, подключение новых словарей (см. «Языки интерфейса»);
- **`performance-measurements`** — замеры производительности (этап 11 плана `initial`);
- **`editor-gaps`** — JSON5/JSONL, YAML-алиасы и `<<`, перемещение в однострочном документе, drag-and-drop строк, кнопки в колонке `#`;
- **`yaml-parser-ast`** — второй (быстрый) YAML-парсер и разблокировка настройки выбора парсера.

## Лицензия

Проект распространяется под [Apache License 2.0](LICENSE).

- [NOTICE](NOTICE) — атрибуция проекта и перечень сторонних зависимостей с их лицензиями.
- [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES) — полные тексты лицензий сторонних зависимостей (требование MIT и ISC), сгруппированные по лицензии.

Copyright 2026 Muratov Dmitry.
