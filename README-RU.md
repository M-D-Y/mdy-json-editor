# MDY JSON Editor

Кроссплатформенный табличный редактор JSON, JSON Schema и OpenAPI (в YAML и JSON) по мотивам Altova XML Spy: документ остаётся текстом, а таблица — лишь удобный вид над ним, поэтому правки не портят комментарии, порядок ключей и форматирование.

Проект состоит из ядра, встраиваемого React-поля, адаптера для MUI и настольного приложения на Electron. Руководство по библиотеке: [на русском](docs/HOW-TO-USE-RU.md) и [на английском](docs/HOW-TO-USE.md).

## Структура репозитория

Это монорепозиторий на npm workspaces. Исходники пакетов — в `packages/`, примеры — в `examples/`.

| Каталог | Пакет |
|---------|-------|
| `packages/core` | `@mdy-json-editor/core` — ядро |
| `packages/ui` | `@mdy-json-editor/ui` — React-компоненты |
| `packages/web-embed` | `@mdy-json-editor/web-embed` — встраиваемый редактор |
| `packages/mui` | `@mdy-json-editor/mui` — адаптер для MUI |
| `packages/app` | `@mdy-json-editor/app` — настольное приложение |
| `examples/web` | `@mdy-json-editor/web` — веб-демо и языковые версии |

## Требования и установка

- Node.js 23+ и npm (версия проверяется полем `engines` в манифестах).

```bash
npm install
npm run build   # проверка лицензий и сборка всех пакетов
npm test        # тесты всех пакетов, включая эталонный документ
```

### Отдельные сборки

| Команда | Назначение |
|---------|------------|
| `npm run build:core` | Ядро |
| `npm run build:ui` | React-компоненты |
| `npm run build:mui` | MUI-адаптер |
| `npm run build:web-embed` | Встраиваемый редактор |
| `npm run build:web` | Самодостаточные HTML-страницы веб-демо |
| `npm run build:app` | Настольное приложение |

`npm run build` начинается с `npm run licenses:check`.

## Веб-демо

```bash
npm run dev:web
# Русские страницы: http://127.0.0.1:5200/index-ru.html и /mui-ru.html
```

Это режим разработки: esbuild в режиме watch пересобирает страницы при изменении исходников, а локальный HTTP-сервер отдаёт готовые HTML. Собранные файлы обновляются, но браузер не перезагружается автоматически — обновите страницу вручную.

Сборка веб-примеров обновляет в `examples/web/` файлы `index-ru.html` и `mui-ru.html`; их можно открыть с диска без сервера. Команды `npm run dev:ui` и `npm run dev:core` пересобирают пакеты при изменениях; остальные команды — в `package.json`.

Сборка настольного приложения и запуск Electron:

```bash
npm run build:app
npx electron packages/app/dist-electron/main.js
```

После `npm install` приложение можно запускать скриптами `examples/run.cmd` (Windows) и `examples/run.sh` (Linux/macOS/Git Bash). Скрипт собирает приложение при необходимости и запускает его; ключи `--build` и `--no-build` управляют пересборкой.

После изменения зависимостей выполните `npm install <пакет>`, затем `npm run licenses:collect` вручную обновит тексты лицензий. `npm run licenses:check` проверяет актуальность текстов, заголовки и допустимость лицензий.

## Лицензия

Проект распространяется под [Apache License 2.0](LICENSE). Атрибуция и перечень зависимостей — в [NOTICE](NOTICE), полные тексты лицензий — в [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES).

Copyright 2026 Muratov Dmitry.
