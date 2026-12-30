# @mdy-json-editor/web-embed

Лёгкий React-редактор JSON-полей для встраивания в сторонние веб-приложения. Основной вход содержит контролируемое поле `EmbeddedJsonField`; YAML, текстовый редактор CodeMirror, диалог и MUI-адаптер не входят в него.

## Установка

Пакет пока не публикуется в npm: в манифесте `private: true`, версия `0.1.0`. Установите его из репозитория через workspace/`file:` или локальный tarball (`npm pack --workspace packages/web-embed`). Для локального tarball нужны также собранные пакеты `@mdy-json-editor/core` и `@mdy-json-editor/ui`; в репозитории они подключаются как workspace-зависимости. Пакет ESM-only; нужны React и React DOM 18 или новее.

```tsx
import { useState } from 'react';
import { EmbeddedJsonField } from '@mdy-json-editor/web-embed';
import '@mdy-json-editor/web-embed/styles.css';

export function JsonConfigField() {
  const [value, setValue] = useState('{"name":"demo","enabled":true}');
  return <EmbeddedJsonField value={value} onChange={setValue} label="Config" locale="en" />;
}
```

Язык по умолчанию — русский. `locale="en"` включает английский; свой словарь передаётся в `messages={{ de: { ... } }}` с частичным переопределением. Светлая и тёмная темы подключаются через `@mdy-json-editor/web-embed/styles/light.css` и `@mdy-json-editor/web-embed/styles/dark.css`, применяются через `data-jte-theme="dark"` или класс `jte-theme-dark`.

## Точки входа

| Entry | Назначение |
|---|---|
| `@mdy-json-editor/web-embed` | `EmbeddedJsonField`, `registerLocale`, `ru` и `en`; JSON по умолчанию |
| `@mdy-json-editor/web-embed/dialog` | `JsonFieldDialog`, `JsonFieldTrigger` и `I18nProvider`; стили диалога уже входят в `@mdy-json-editor/web-embed/styles.css` |
| `@mdy-json-editor/web-embed/yaml` | Opt-in: импорт регистрирует YAML-бэкенд и экспортирует `createYamlEditor` |
| `@mdy-json-editor/web-embed/text` | Opt-in CodeMirror `CodeEditor`; установите `@codemirror/lang-json`, `@codemirror/lang-yaml`, `@codemirror/autocomplete`, `@codemirror/commands`, `@codemirror/language`, `@codemirror/state`, `@codemirror/view` и `@lezer/highlight` (необязательные peer-зависимости) |
| `@mdy-json-editor/web-embed/styles.css` | Стили поля, диалога и кнопки-триггера; темы — отдельные файлы `styles/light.css` и `styles/dark.css` |

Для YAML импортируйте opt-in до первого рендера поля:

```ts
import '@mdy-json-editor/web-embed/yaml';
import { EmbeddedJsonField } from '@mdy-json-editor/web-embed';

<EmbeddedJsonField value={'name: demo\n'} />;
```

Без этого импорта `format="auto"` разбирает документ как JSON; для YAML-схемы или `format="yaml"` также нужен `@mdy-json-editor/web-embed/yaml`. Импорт `@mdy-json-editor/core` (как и прежние приложения) регистрирует YAML-бэкенд для совместимости; лёгкий вход `@mdy-json-editor/ui/embedded-json-field` — нет.

## Вес

Бюджет основного входа — до 180 КБ raw / 60 КБ gzip для React-поля + ядра + JSON + локалей без MUI, CodeMirror, YAML и диаграммы. В текущем реальном замере пустого Vite React-приложения с `react`/`react-dom` основной JS-чанк занимает около **409 КБ raw / 126 КБ gzip**, включая React; CSS — около **39 КБ / 7,1 КБ gzip**. Валидация AJV загружается отдельными ленивыми чанками; YAML, CodeMirror, MUI и диаграмма в основном графе отсутствуют. Бюджет 180/60 КБ не достигается в полной конфигурации с React и виртуализацией; дальнейшее разбиение или корректировка цели требуют отдельного решения владельца. Пакеты проверены сборкой внешнего Vite-потребителя и тестами. Полный демо-пример со всеми вариантами подключения — `examples/web/index.html` (русская) и `examples/web/index-en.html` (английская), страницы запускаются через `npm run dev:web`; все секции, примеры и вложенные поля при загрузке свёрнуты и раскрываются по клику, а у плашек есть описания и миниатюры реальных примеров с просмотром по клику; под каждым полем — readonly textarea той же высоты с обрезанным текстом JSON.

## Связанные пакеты

`@mdy-json-editor/ui` теперь публикует лёгкий subpath `embedded-json-field` и отдельные `dialog` / `text`; `@mdy-json-editor/mui` остаётся отдельным пакетом. Пакет не публикуется в npm.
