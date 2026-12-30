# MDY JSON Editor — как использовать встроенные компоненты

Инструкция по функциональности веб-демо: [русский index](<../examples/web/index-ru.html>), [English index](<../examples/web/index.html>), [русский MUI](<../examples/web/mui-ru.html>) и [English MUI](<../examples/web/mui.html>). Демо собираются из React-исходников как самодостаточные HTML-страницы и показывают не только рендер, но и фактическое подключение компонентов.

## 1. Пакеты и точки входа

| Пакет или точка входа | Компоненты и функции | Для чего |
|---|---|---|
| `@mdy-json-editor/web-embed` | `EmbeddedJsonField`, `registerLocale`, `describeLocale`, словари `ru`, `en` | Основной лёгкий вход: таблица JSON в React. YAML, диалог, CodeMirror и MUI в этот вход не входят. |
| `@mdy-json-editor/web-embed/yaml` | `createYamlEditor`, регистрация YAML-бэкенда побочным эффектом импорта | Включает YAML; без импорта вход по умолчанию работает с JSON. |
| `@mdy-json-editor/web-embed/dialog` | `JsonFieldDialog`, `JsonFieldTrigger`, `I18nProvider`, `describeLocale` | Модальное окно и поле-триггер с кнопкой. |
| `@mdy-json-editor/web-embed/text` | `CodeEditor`, `errorMarks` | Отдельный редактор текста с подсветкой синтаксиса на CodeMirror. |
| `@mdy-json-editor/web-embed/styles.css` | CSS | Стили поля, триггера и диалога; пресеты тем — `styles/light.css` и `styles/dark.css`. |
| `@mdy-json-editor/ui` | `EmbeddedJsonField`, `JsonFieldTrigger`, `JsonFieldDialog`, `SchemaDiagram`, `I18nProvider`, `CodeEditor` | Полный React-набор из кнопочных «controls» плюс диаграмма JSON Schema. |
| `@mdy-json-editor/ui/embedded-json-field` | `EmbeddedJsonField` и вспомогательные экспорты | Облегчённая точка входа поля без диаграммы и CodeMirror. |
| `@mdy-json-editor/ui/dialog`, `@mdy-json-editor/ui/text` | Диалог/триггер и текстовый редактор | Отдельные входы UI. Для текста установите CodeMirror; его пакеты не входят в основной вход `web-embed`. |
| `@mdy-json-editor/core` | `createEditor`, типы `EditorModel`, настройки `SchemaDiagram` (`DEFAULT_SCHEMA_DISPLAY`, `normalizeDisplaySettings`) | Модель JSON/YAML и API для неё. В демо `createEditor` создаёт модели JSON, а `createYamlEditor` — модель с включённым YAML. |
| `@mdy-json-editor/mui` | `JsonTextField`, `JsonInputDialog`, адаптеры темы | Поля и кнопки в оформлении MUI; пакеты MUI/Emotion должны быть установлены в приложении. |

Это не публикация в npm: пакеты репозитория имеют `private: true`. В этом репозитории `@mdy-json-editor/web-embed` является фасадом над `@mdy-json-editor/ui` и `@mdy-json-editor/core`: основной вход экспортирует лёгкое поле, а дополнительные — только перечисленные ниже. Для React-приложений ESM нужны React и React DOM 18+; основной вход `web-embed` по умолчанию понимает JSON, не MUI, CodeMirror, диаграммы и YAML.

## 2. Запуск демо

```bash
npm install
npm run dev:web
```

После запуска открывается `http://127.0.0.1:5200/` — русская страница без MUI. Английская версия — `http://127.0.0.1:5200/index.html`, примеры MUI — `http://127.0.0.1:5200/mui-ru.html` (рус.) и `http://127.0.0.1:5200/mui.html` (англ.). Для автономного открытия файла без сервера выполните `npm run build:web` (или полный `npm run build`); готовые HTML лежат в `examples/web/` и встраивают JS, CSS и изображения. Все четыре страницы свёрнуты при загрузке: щелчок раскрывает панели и карточки, а на кнопке рекурсии `aria-expanded` отражает состояние. Кнопки «Temа/Тема» переключают светлую и тёмную тему; переключатель «Только чтение / Read only» блокирует редактирование, но оставляет раскрытие и навигацию.

> Примечание. В сгенерированных HTML также есть встроенный Regex CodeMirror для поиска невидимых Unicode-символов (BiDi-управляющие). Это не видимый текст и не элементы страницы.

## 3. Базовое поле `EmbeddedJsonField`

### 3.1. Что умеет таблица

Таблица — проекция текста JSON/YAML: правки меняют минимальный диапазон исходного текста, сохраняя расположение остальных данных, пробелы и, где это поддерживает формат, комментарии. Документ остаётся источником истины. Основные действия:

- редактировать значения, ключи и типы в ячейках; `Enter`/`F2` — правка, `Tab` — следующее поле, `Delete` удаляет, `Insert` добавляет;
- разворачивать и сворачивать узлы (стрелка у корня, кнопки «Развернуть всё» / «Свернуть всё»), менять порядок элементов, видеть краткое представление значения;
- отменять и повторять изменения (`Undo`/`Redo`); ошибки синтаксиса приходят с позицией, правка невалидного документа не перезаписывает последний валидный текст;
- работать с `readOnly`, `disabled`, `error`, `helperText`, `label`, `required`, `maxHeight` и `defaultDepth`; `defaultDepth={0}` в демо оставляет дерево свёрнутым. `schema` поле проверяет переданную JSON/YAML-схему. `columns`, `confirm`, `onError`, `onBlur`, `onActiveChange`, `hideUndoRedo`, `hideExpandCollapse` позволяют адаптировать таблицу к форме или приложению.

Под каждым из управляемых полем в демо выведен **только для чтения** `textarea`, синхронизированный с `value`: в нём показан исходный JSON (для YAML — приведённый к JSON), обрезанный по лимиту, высота повторяет поле. Это диагностический элемент демо, а не публичный API библиотеки.

### 3.2. Управляемое поле

```tsx
import { useState } from 'react';
import { EmbeddedJsonField } from '@mdy-json-editor/web-embed';
import '@mdy-json-editor/web-embed/styles.css';

export function JsonField() {
  const [text, setText] = useState('{"name":"demo"}');
  return <EmbeddedJsonField value={text} onChange={setText} format="auto" label="Configuration" locale="en" />;
}
```

`value` — строка документа, а не распарсенный объект. После каждой правки поле вызывает `onChange(nextText, editor)` и показывает значение, переданное через `value` при следующем рендере. Если в демо несколько управляемых примеров имеют один `controlledText`/`setControlledText`, изменение в одном обновляет остальные. Если `editor` не передан, поле создаёт модель само. `readOnly` запрещает правки; `disabled` отмечает поле как отключённое.

### 3.3. Неуправляемый режим с моделью

```tsx
import { useEffect, useState } from 'react';
import { createEditor } from '@mdy-json-editor/core';
import { EmbeddedJsonField } from '@mdy-json-editor/web-embed';
import '@mdy-json-editor/web-embed/styles.css';

export function ModelField() {
  const [model] = useState(() => createEditor({ text: '{"a": 1}', defaultDepth: 0 }));
  const [text, setText] = useState(model.text);
  useEffect(() => model.subscribe(() => setText(model.text)), [model]);
  return <EmbeddedJsonField editor={model} maxHeight={420} readOnly={false} />;
}
```

Поле работает с методом модели и её событиями. Раскрытие веток и история Undo/Redo относятся к модели, поэтому остаются у страницы и переживают перерисовку компонента. В демо страница владеет `model/text` и при выборе образца вызывает `model.setText(next.text, { record: false })`; подписка в примере выше только отражает изменения в собственном `useState` и **не** передаёт `value`/`onChange` полю. Для программного изменения используйте `createEditor(...)` или `createYamlEditor(...)` (см. следующий раздел), а не пытайтесь переписать строку снаружи без модели.

### 3.4. Краткое поле с кнопкой: `JsonFieldTrigger`

```tsx
import { JsonFieldTrigger } from '@mdy-json-editor/web-embed/dialog';

<JsonFieldTrigger mode="inline" value={text} onChange={setText} label="Configuration" fieldProps={{ defaultDepth: 0 }} />
<JsonFieldTrigger mode="dialog" value={text} onChange={setText} label="Configuration" title="Edit configuration" readOnly={readOnly} />
```

`mode="inline"` показывает однострочное поле с форматом и числом строк (например, `JSON · lines: 1342`) и кнопкой справа. Кнопка раскрывает таблицу под полем; повторный клик закрывает её. `mode="dialog"` открывает таблицу в модальном окне. Размер и заголовок окна настраиваются через `title`, `width`, `height`; `fieldProps` принимает параметры `EmbeddedJsonField`; `editor` можно передать вместо управляемого текста. У компонента доступны `open()`/`close()` через `ref`. Для диалога нужны стили `@mdy-json-editor/web-embed/styles.css`.

### 3.5. Модальное окно: `JsonFieldDialog`

```tsx
import { useState } from 'react';
import { JsonFieldDialog } from '@mdy-json-editor/web-embed/dialog';

const [open, setOpen] = useState(false);
<JsonFieldDialog open={open} value={text} onChange={setText} onClose={() => setOpen(false)} title="Edit configuration" />
```

Окно создаёт собственную модель из `value` при открытии. Кнопки «Применить / Apply» и «OK» передают результат в `onChange`; «Применить» оставляет окно открытым, «OK» передаёт результат и закрывает её. «Отмена / Cancel», `Esc` и клик по затемнению закрывают без сохранения. Если документ невалиден, Apply/OK отключаются. В `readOnly` остаётся только закрытие; фокус по закрытии возвращается на вызвавший элемент, а `Tab` не выходит за пределы диалога. `autoDark` включает автоматическую тёмную тему.

### 3.6. Работа с YAML

Подключите YAML **до первого рендера** поля и затем задайте `format="yaml"`:

```ts
import '@mdy-json-editor/web-embed/yaml';
import { createYamlEditor } from '@mdy-json-editor/web-embed/yaml';
import { EmbeddedJsonField } from '@mdy-json-editor/web-embed';

<EmbeddedJsonField value={yamlText} onChange={setYamlText} format="yaml" />;
```

Побочный регистрирующий импорт включает YAML-бэкенд; `createYamlEditor` создаёт модель с YAML (и предоставляет общий API `EditorModel`). Для поля с `format="yaml"` можно также передать `editor`: `const model = createYamlEditor({ text: yaml, defaultDepth: 0 })`. `format="auto"` без YAML-импорта разбирает документ как JSON. В демо карточка 5 — подключение синтаксиса; свойство `value` в ней всё ещё строка. Подпись пользовательского поля задаётся `label`, но в демо она намеренно не видна в карточках, показывающих внутренний редактор.

### 3.7. Текст с подсветкой: `CodeEditor`

```tsx
import { CodeEditor } from '@mdy-json-editor/web-embed/text';
import '@mdy-json-editor/web-embed/styles.css';

<CodeEditor editor={yamlModel} ariaLabel="YAML editor" readOnly={false} />;
```

`CodeEditor` принимает **модель** `editor`, а не `value`; `readOnly` запрещает ввод, `debounceMs` задаёт задержку передачи правок в модель, `ariaLabel` — доступную подпись. Редактор подсвечивает JSON/YAML и отмечает ошибки. Он живёт в отдельной точке входа: CodeMirror не входит в основной `web-embed`; установите в приложение необходимые peer-пакеты CodeMirror (`@codemirror/lang-json`, `@codemirror/lang-yaml`, `@codemirror/autocomplete`, `@codemirror/commands`, `@codemirror/language`, `@codemirror/state`, `@codemirror/view`, `@lezer/highlight`). Карточка 6 демонстрирует `CodeEditor` как отдельный редактор; в модели поле может дополнительно добавить режим текста через `allowTextToggle` и `textRenderer={editor => <CodeEditor editor={editor} />}`.

## 4. Язык интерфейса

По умолчанию интерфейс на русском, независимо от языка системы. Если `I18nProvider` из `@mdy-json-editor/web-embed/dialog` оборачивает приложение, `locale` задаёт язык для всего дерева компонентов: `<I18nProvider locale="en">…</I18nProvider>`. Эквивалентный провайдер из `@mdy-json-editor/ui` также доступен через полный вход.

```tsx
import { EmbeddedJsonField, registerLocale } from '@mdy-json-editor/web-embed';
import { I18nProvider } from '@mdy-json-editor/web-embed/dialog';
import { en } from '@mdy-json-editor/web-embed';

registerLocale('fr', { ...en, 'field.documentType': 'Type de document' });

<I18nProvider locale="fr">
  <EmbeddedJsonField value={text} onChange={setText} />
</I18nProvider>;
```

Частичный словарь можно передать без внешнего реестра через `messages={{ de: { 'field.documentType': 'Dokumenttyp' } }}` и `locale="de"` у поля или провайдера. Отсутствующие ключи берутся из русского словаря. `registerLocale` регистрирует словарь один раз при загрузке приложения; в демо так добавлен `fr`, а немецкий показан как инлайн-словарь. Атрибуты `locale` и `messages` — пропсы React; они не становятся свойствами JSON-документа. В карточке 7 показаны два языковых варианта и оба способа предоставления словарей.

## 5. `SchemaDiagram` и Design View

```tsx
import { useState } from 'react';
import { DEFAULT_SCHEMA_DISPLAY, createEditor, normalizeDisplaySettings } from '@mdy-json-editor/core';
import { SchemaDiagram } from '@mdy-json-editor/ui';

const [editor] = useState(() => createEditor({ text: schemaJson }));
const [settings, setSettings] = useState(() => normalizeDisplaySettings(DEFAULT_SCHEMA_DISPLAY));

<SchemaDiagram
  editor={editor}
  height="640px"
  settings={settings}
  onSettingsChange={setSettings}
  onLoadProfile={async () => readJsonFile()} // { name, text } | null
  onSaveProfile={async (text, name) => saveTextFile(name, text)}
  onAddExternalSchema={async () => readJsonOrYamlFile()} // { name, text, path? } | null
  onRefreshExternalSchema={async (name, path) => readJsonOrYamlFile()}
/>;
```

`SchemaDiagram` доступен из полного `@mdy-json-editor/ui` и не появляется в основном входе `web-embed`. Он рисует Design View для JSON Schema: карточки и дерево связанных типов, массив/объект, типы, ограничения и свойства. Выбор узла показывает инспектор; можно менять элементы, `type`, `required`, `enum`, `default`, ограничения, назначать `title`/`description`, добавлять свойства/элементы, переименовывать и удалять. `Specified` у свойства или определения — признак присутствия в JSON: снятие убирает элемент из документа, но сохраняет параметры в **снимке текущей сессии**; возврат признака восстанавливает элемент. Это не сохранение снимка в файл и снимки не переживают перезагрузку.

В дополнительной панели доступны:

- переключение версии JSON Schema (`draft-07`, `2019-09`, `2020-12`); для неподдерживаемой версии редактирование блокируется;
- загрузка/обновление внешних схем JSON/YAML для разрешения `$ref`;
- масштаб, панорамирование, вписывание в экран, поиск и экспорт SVG;
- настройки (`settings` управляемо) и профили отображения (`Default`, `Compact`, `Detailed`, загрузка/сохранение профиля JSON);
- Tree/Table overview, переход к тексту/позиции и общая правка модели.

В демо кнопки файловых операций `onLoadProfile`, `onSaveProfile`, `onAddExternalSchema`, `onRefreshExternalSchema` открывают системный выбор файла или скачивание; это код страницы, а не `SchemaDiagram`. Компонент также принимает `readOnly`, `onShowText`, `onExportSvg`, `onError`, `locale`, `messages`. Для OpenAPI и неподдерживаемой версии показывается просмотр/пояснение без редактирования. Снимки Specified и внешние схемы существуют только в сессии; в документ они не пишутся.

## 6. MUI-адаптер

Демо `mui-ru.html` и `mui.html` показывают одинаковые сценарии на русском и английском. Пакет `@mdy-json-editor/mui` содержит:

- **`JsonTextField`** — однострочное поле в стиле `TextField`: сводка формата/числа строк, icon-кнопка открывает таблицу в диалоге. Принимает `value`, `onChange`, `readOnly`, `label`, `helperText`, `error`, `onBlur`, `dialogTitle`, `size`, а также `editor` и `defaultDepth`. В режиме `readOnly` открывается просмотр без редактирования.
- **`JsonInputDialog`** — отдельная кнопка, которая открывает `JsonFieldDialog`; принимает те же данные/настройки диалога, а также `buttonLabel`, `viewButtonLabel`, `variant` (`text`/`outlined`/`contained`), `size`, `disabled`, `title`, `readOnly`. Apply/OK/Cancel подчиняются тем же правилам, что в обычном диалоге.
- **`useJteThemeVars` / `themeVars`** — передают палитру MUI в CSS-переменные `--jte-*`. MUI и Emotion должны быть установлены приложением; без MUI `@mdy-json-editor/ui` продолжает работать.

Пример страницы:

```tsx
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { JsonTextField, JsonInputDialog } from '@mdy-json-editor/mui';

const theme = createTheme({ palette: { mode: 'light' } });
<ThemeProvider theme={theme}>
  <JsonTextField label="Configuration" value={text} onChange={setText} size="small" />
  <JsonInputDialog value={text} onChange={setText} buttonLabel="Open configuration dialog" />
</ThemeProvider>;
```

В демо также есть `JsonFieldTrigger mode="inline"` из UI и `JsonTextField` внутри MUI `Drawer`: оба работают с тем же состоянием `config`; переключатель «Тема / Theme» меняет палитру, а «Только чтение / Read only» — доступность правок. На странице поля и диалог имеют кнопки MUI, а вложенный встроенный редактор показывает ту же таблицу под однострочным полем. Тема применяется к диалогу и полю через атрибуты `data-mui-theme`/`data-jte-theme` и CSS-переменные.

## 7. Темы, встраивание и оформление

- Подключите общие стили: `import '@mdy-json-editor/web-embed/styles.css'` (для `web-embed`) или `@mdy-json-editor/ui/styles.css` (для UI). `web-embed` уже содержит стили диалога/триггера; в `ui` совместимые стили входят в основной пакет.
- Готовая тёмная тема: `<div data-jte-theme="dark"><EmbeddedJsonField … /></div>`; пресеты `@mdy-json-editor/web-embed/styles/light.css` и `/styles/dark.css` (или аналоги в `ui`) задают `--jte-*`. Светлая тема — значение по умолчанию.
- Своя тема: переопределите переменные `--jte-fg`, `--jte-bg`, `--jte-border`, `--jte-accent`, `--jte-head-bg`, `--jte-hover`, `--jte-active` и т. д. Полный набор смотрите в стилях библиотеки. `autoDark` у поля включает следование системной цветовой схеме, не выбирая тёмную тему автоматически без флага.
- Для встраивания на обычной странице используйте `@mdy-json-editor/web-embed`; если не нужны диаграмма, YAML и CodeMirror, можно взять `@mdy-json-editor/ui/embedded-json-field` (путь импорта остаётся частью полного пакета UI и исторически совместим с полным входом). Основной `web-embed` не тянет CodeMirror, MUI и диаграмму; YAML и диалог подключаются как отдельные entry.

## 8. Практические советы и ограничения

- Большие пользовательские данные держите в модели (`createEditor`/`createYamlEditor`), а не копируйте их между несколькими полями через `value`.
- Монтирование `CodeEditor` и диаграммы требует соответственно CodeMirror и `@mdy-json-editor/ui`; ошибки импорта проверьте до сборки.
- YAML-якоря, алиасы и ключи слияния `<<` доступны для просмотра; не рассчитывайте на их полноценное редактирование. Сохранение исходного форматирования и комментариев зависит от backend и возможностей формата.
- Невидимые BiDi-коды в минифицированном JavaScript являются встроенным регуляром поиска CodeMirror, а не видимым текстом интерфейса.
- Для нового языка не нужно менять компоненты: зарегистрируйте полный словарь `registerLocale` или передайте частичный `messages`; для отдельного дерева оберните его в `I18nProvider`. Для кастомной темы не используйте удалённый `brand` как встроенный вариант: это пример CSS с теми же переменными `--jte-*`.
- Для MUI используйте `ThemeProvider` приложения и `JsonTextField`/`JsonInputDialog`; для не-MUI приложения применяйте `@mdy-json-editor/ui/embedded-json-field` или `@mdy-json-editor/ui` и подключайте стили.

## 9. Быстрая проверка

1. `npm run build:web` пересоберёт четыре HTML-файла; откройте их без сервера или через `npm run dev:web`.
2. В `index-ru.html` разверните панель `web-embed`: карточки 1–2 открывают редактор под полем/в диалоге, 3–4 показывают управляемое поле и модель, 5 — YAML, 6 — CodeMirror, 7 — русский/немецкий/французский и `I18nProvider`.
3. В `mui-ru.html` переключите тему, «Только чтение» и откройте `Drawer`; нажмите кнопку поля и кнопку `JsonInputDialog`, проверьте Apply/OK/Отмена.
4. В разделе `SchemaDiagram` откройте JSON Schema, поменяйте `Specified` у свойства, потом верните его до перезагрузки страницы; проверьте профили и загрузку внешней схемы.

Исходники демо: `examples/web/src/AppRu.tsx`, `App.tsx`, `MuiPageRu.tsx`, `MuiPage.tsx`, `styles.css`. Шаблоны страниц — `examples/web/templates/`, сборщик — `examples/web/build-examples.mjs`.
