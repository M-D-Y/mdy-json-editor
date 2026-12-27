# JSON Table Editor

Кроссплатформенный табличный редактор JSON / JSON Schema / OpenAPI по мотивам Altova XML Spy.

> **Статус: в разработке.** Выполнены этапы 1–10 и доработки этапа 4 согласованного плана
> ([TODO/initial/PLAN.md](TODO/initial/PLAN.md), раздел 16 «Ход выполнения»).

## Что работает сейчас

- **Ядро (`@mdy-json-editor/core`)** — без DOM и Node.js:
  - разбор JSON/JSONC и YAML в дерево узлов с позициями в тексте;
  - таблица как проекция над текстом; разворот узлов, всего дерева и поддеревьев;
  - правки значений, ключей, добавление и удаление узлов текстом по диапазонам —
    нетронутые части файла, комментарии и форматирование сохраняются байт-в-байт;
  - перемещение узлов вверх-вниз, undo/redo; сообщения об ошибках с позицией.
- **Интерфейс (`@mdy-json-editor/ui`)** — встраиваемое поле `JsonField`:
  дерево-таблица с виртуализацией прокрутки, клавиатурная навигация, панель действий,
  сообщения об ошибках; работает в управляемом и неуправляемом режиме;
  - правка в таблице: значение (текст, число, флажок), ключ, тип узла;
  - добавить поле или элемент, удалить, переместить — кнопками и клавишами
    (Enter / F2 — правка, Delete, Insert, Alt+↑/↓).
- **Массив объектов в виде таблицы** — переключатель `List | Table` у узла-массива:
  строка — элемент, колонка — ключ; правка ячеек на месте, добавление и удаление элементов,
  по 100 элементов на страницу; вложенный объект или массив в ячейке разворачивается
  деревом под строкой и правится там же; создание отсутствующего поля и выбор типа — один шаг отмены.
- **Текстовый вид** — CodeMirror 6 в отдельном entry `@mdy-json-editor/ui/text`:
  подсветка, номера строк, сворачивание кода, подчёркивание синтаксических ошибок, общая с таблицей
  история; переход из сообщения об ошибке и из строки таблицы к позиции в тексте.
- **Колонки свойств схемы** — у свойств JSON Schema и OpenAPI в таблице показываются и правятся
  Format, Enum и Default; остальной текст файла не меняется.
- **Схемы и Required** — schema walker распознаёт схемы в JSON Schema и OpenAPI (включая контексты
  `components.schemas`, ответы, параметры, `allOf`/`oneOf`/`anyOf`, `$ref`); колонка Required
  добавляет и убирает имя свойства в `required[]` родительской схемы.
- **Валидация** — синтаксис, метасхема JSON Schema, обязательная структура OpenAPI и данные по
  внешней схеме (`schema` у `JsonField`); ошибки показываются с позицией и переходом к строке.
- **Модальное окно поля** — `JsonFieldDialog` с кнопками Cancel / Apply / OK; правки уходят
  наружу только по Apply или OK, при синтаксических ошибках они заблокированы, в режиме просмотра
  остаётся одна кнопка Close.
- **Пример встраивания (`@mdy-json-editor/web`)** — `examples/web`: управляемое и неуправляемое
  поле в обычной веб-странице, без Electron и MUI.
- **Темы** — светлая по умолчанию, тёмная и собственные: тема выбирается атрибутом
  `data-jte-theme` на контейнере, все цвета — переменные `--jte-*`; пресеты
  `styles/light.css` и `styles/dark.css`.
- **MUI-адаптер (`@mdy-json-editor/mui`)** — `JsonTextField` в оформлении `TextField` с кнопкой
  раскрытия и `JsonInputDialog`; поле следует теме приложения (светлая, тёмная, своя палитра).
- **Приложение (`@mdy-json-editor/app`)** — окно с видами Grid | Text | Split, меню File / Edit / View / Help,
  тулбаром, открытием и сохранением файлов (Ctrl+O / Ctrl+S / Ctrl+Shift+S), перетаскиванием файла
  на окно, запросом при закрытии с несохранёнными изменениями и диалогом настроек
  (выбор YAML-парсера, быстрый парсер заблокирован до после MVP).

## Что ещё не работает

- перемещение в однострочном документе и drag-and-drop строк;
- колонка Required, полный schema walker и контексты OpenAPI (этап 10);
- поддержка языков интерфейса (этап 23 плана);
- JSON5 не читается; YAML-алиасы и ключи слияния `<<` — только для чтения.

## Архитектура

Монорепозиторий на npm workspaces:

| Пакет | Описание |
|-------|----------|
| `packages/core` | `@mdy-json-editor/core` — модель документа, разбор, правки, история |
| `packages/ui` | `@mdy-json-editor/ui` — React-компоненты поля; peer: `react` >= 18 |
| `packages/mui` | `@mdy-json-editor/mui` — адаптер поля к MUI; MUI и Emotion — необязательные peer |
| `packages/app` | `@mdy-json-editor/app` — приложение (Electron-обёртка и веб-сборка) |
| `examples/web` | `@mdy-json-editor/web` — пример встраивания в веб-страницу |

Все пакеты — workspaces одного монорепозитория: `node_modules` и `package-lock.json` одни, в корне.
Каждый пакет ставится и собирается отдельно:

```bash
npm install -w @mdy-json-editor/ui   # зависимости только этого пакета
npm run build:ui                     # сборка только этого пакета
```

## Требования

- Node.js 20+ и npm

## Сборка и тесты

```bash
npm install
npm run build   # проверка лицензий → core → ui → mui → web → app
npm test        # ядро, интерфейс и MUI-адаптер (Vitest + jsdom)
```

`build:ui` собирает ESM-бандлы `dist/index.js` и `dist/text/index.js` (CodeMirror — только во втором)
и падает, если в основной бандл попали CodeMirror или модули Node/Electron.

`build:mui` собирает `@mdy-json-editor/mui`; MUI, Emotion и пакеты репозитория остаются внешними
(в бандл не попадают).

`build` начинается с `npm run licenses:check`: он проверяет, что `THIRD_PARTY_LICENSES` актуален,
заголовки лицензий стоят во всех исходниках и у зависимостей нет запрещённых лицензий.

### Добавили или обновили зависимость

```bash
npm install <пакет>             # или npm install после правки package.json
npm run licenses:collect        # пересобрать THIRD_PARTY_LICENSES из node_modules
npm run build                   # проверка лицензий и полная сборка
```

`licenses:collect` нужно запускать вручную: файл с текстами лицензий попадает в коммит, поэтому
сборка не переписывает его сама, а падает с подсказкой, пока он не обновлён. Если у новой
зависимости лицензия не входит в разрешённые, `npm run licenses:check` назовёт пакет и лицензию
и подскажет, где добавить её в список (`scripts/collect-licenses.mjs` и `--onlyAllow` в `package.json`).

## Запуск в браузере

```bash
npm run build:core && npm run build:ui
cd packages/app && npx vite --config vite.web.config.ts
```

Запуск под Electron: `npm run build`, затем
`npx electron packages/app/dist-electron/main.js`. Бинарник Electron берётся из кеша
`%LOCALAPPDATA%\electron\Cache` (установочный скрипт npm по умолчанию не запускается).

Сборка установщика (Windows, NSIS + portable):

```bash
cd packages/app && npx electron-builder --win
```

Результат — `packages/app/release/JSON Table Editor-<версия>-x64-setup.exe` и `…-portable.exe`.
`electron-builder` скачивает свои инструменты в `%LOCALAPPDATA%\electron-builder\Cache`; если
папка недоступна для записи, задайте `ELECTRON_BUILDER_CACHE` и `ELECTRON_CACHE` на доступный путь.

## Встраивание

```tsx
import { JsonField } from '@mdy-json-editor/ui';
import '@mdy-json-editor/ui/styles.css';

<JsonField value={text} onChange={setText} format="auto" label="Config" />
```

Неуправляемый режим — модель снаружи (развёрнутость и история живут в ней):

```tsx
import { createEditor } from '@mdy-json-editor/core';
import { JsonField } from '@mdy-json-editor/ui';

const editor = createEditor({ text, format: 'auto' });
<JsonField editor={editor} maxHeight={420} />;
```

Модальное окно — то же поле на весь экран:

```tsx
import { JsonFieldDialog } from '@mdy-json-editor/ui';

<JsonFieldDialog open={open} value={text} onChange={setText} onClose={() => setOpen(false)} title="Edit config" />;
```

В MUI-приложении — поле в оформлении `TextField` с кнопкой раскрытия:

```tsx
import { JsonTextField } from '@mdy-json-editor/mui';

<JsonTextField label="Config" value={text} onChange={setText} size="small" />;
```

### Темы

По умолчанию тема светлая. Тема задаётся атрибутом на контейнере:

```tsx
<div data-jte-theme="dark">…</div>   {/* или "light", или своё имя */}
```

Своя тема — это свой CSS с переменными `--jte-*` (пример — `packages/ui/src/styles/dark.css`).
Системная тёмная тема включается только опцией `autoDark` у поля. Готовые пресеты:
`@mdy-json-editor/ui/styles/light.css` и `@mdy-json-editor/ui/styles/dark.css`.

Без MUI: `@mdy-json-editor/ui` + `styles.css` — MUI не нужен. С MUI: `@mdy-json-editor/mui`,
MUI и Emotion ставит приложение; у пакета они необязательные peer-зависимости.

Пример встраивания: `npm run dev:web` (или `npm run build:web` для сборки `examples/web/dist`).
Страницы примера: `http://127.0.0.1:5200/` (без MUI, с переключением тем) и
`http://127.0.0.1:5200/mui.html` (MUI: `JsonTextField`, диалог, Drawer, светлая и тёмная тема).

## Скрипты

| Команда | Описание |
|---------|----------|
| `npm run build:core` / `build:ui` / `build:mui` / `build:web` / `build:app` | Сборка пакетов по отдельности |
| `npm run build` | Проверка лицензий и полная сборка (core → ui → mui → web → app) |
| `npm run test:core` / `test:ui` / `test:mui` / `test:app` / `test` | Тесты ядра, интерфейса, MUI-адаптера, приложения, все |
| `npm run dev:core` / `dev:ui` | Пересборка пакетов при изменениях |
| `npm run dev:web` | Пример встраивания в браузере (http://127.0.0.1:5200) |
| `npm run licenses:collect` | Пересобрать `THIRD_PARTY_LICENSES` из `node_modules` (запускать после изменения зависимостей) |
| `npm run licenses:check` | Проверить `THIRD_PARTY_LICENSES`, заголовки лицензий и допустимость лицензий зависимостей (входит в `build`) |
| `npm run licenses:headers` | Проставить заголовки лицензии в новых исходных файлах |

## Лицензия

Проект распространяется под [Apache License 2.0](LICENSE).

- [NOTICE](NOTICE) — атрибуция проекта и перечень сторонних зависимостей с их лицензиями.
- [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES) — полные тексты лицензий сторонних зависимостей
  (требование MIT и ISC), сгруппированные по лицензии.

Copyright 2026 Muratov Dmitry.
