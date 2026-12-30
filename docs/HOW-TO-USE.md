# MDY JSON Editor — руководство по библиотеке

MDY JSON Editor — React-библиотека для редактирования JSON, JSON Schema и OpenAPI в YAML и JSON. Документ хранится как текст, а табличное и графическое представления работают поверх одной модели. Пользователь может править значения в таблице, переключаться на текст с подсветкой синтаксиса или видеть схему как диаграмму.

Эта инструкция описывает **возможности и API библиотеки**. Веб-страницы не являются частью библиотечного API: они служат примерами использования. Попробовать компоненты можно в [веб-демо без MUI](<../examples/web/index.html>) или в [MUI-демо](<../examples/web/mui.html>).

## 1. Из каких пакетов собрать приложение

| Пакет | Что предоставляет |
|---|---|
| `@mdy-json-editor/core` | Модель документа `EditorModel`, `createEditor()`, правки, история, валидация, схема и раскладка графа. Работает без DOM и React. |
| `@mdy-json-editor/ui` | React-компоненты: `EmbeddedJsonField`, `JsonFieldTrigger`, `JsonFieldDialog`, `SchemaDiagram`, `CodeEditor`, `I18nProvider`. Основные поля доступны через полный вход. |
| `@mdy-json-editor/ui/embedded-json-field` | Облегчённая точка входа поля без диаграммы и CodeMirror. |
| `@mdy-json-editor/ui/text` | Отдельный `CodeEditor` на CodeMirror; тяжёлые зависимости текста не входят в основной вход UI. |
| `@mdy-json-editor/web-embed` | Лёгкий React-редактор JSON: `EmbeddedJsonField`, `registerLocale` и словари `ru`/`en`. Без MUI, YAML, диаграммы и CodeMirror в основном входе. |
| `@mdy-json-editor/web-embed/yaml` | Опциональный YAML-бэкенд и `createYamlEditor()`. |
| `@mdy-json-editor/web-embed/dialog` | `JsonFieldDialog`, `JsonFieldTrigger`, `I18nProvider`. |
| `@mdy-json-editor/web-embed/text` | `CodeEditor` и `errorMarks`; CodeMirror подключается как отдельная зависимость. |
| `@mdy-json-editor/mui` | Адаптер `JsonTextField`, `JsonInputDialog` и интеграция палитры MUI с CSS-переменными `--jte-*`. |

Пакеты этой версии не публикуются в npm: в их манифестах стоит `private: true`. Их можно подключать из локального workspace, tarball или собранных артефактов — по правилам вашего приложения. `web-embed` является фасадом над `ui` и `core`, поэтому основной вход `web-embed` не заменяет полный набор UI. Нужны React и React DOM версии 18 или новее. Для MUI-адаптера MUI и Emotion устанавливаются в приложении. Для CodeMirror требуется отдельно установить его пакеты с peer-зависимостями: `@codemirror/lang-json`, `@codemirror/lang-yaml`, `@codemirror/autocomplete`, `@codemirror/commands`, `@codemirror/language`, `@codemirror/state`, `@codemirror/view`, `@lezer/highlight`.

## 2. Начало работы: основной сценарий

Модель документа создаётся в ядре, а компоненты показывают её данные и вносят правки в неё.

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

Для простого поля с внешним состоянием тот же компонент можно использовать без ручного создания модели:

```tsx
const [text, setText] = useState('{"name": "demo"}');
<EmbeddedJsonField value={text} onChange={setText} label="Configuration" locale="en" />;
```

`value` — строка документа, а не JavaScript-объект. Управляемое поле создаёт модель из `value`, сообщает о каждом изменении через `onChange(nextText, editor)` и при следующем рендере показывает новое значение. Если страница передаёт модель через `editor`, поле использует её; `value` и `onChange` в таком режиме не нужны. Раскрытие веток и история отмены в обоих случаях принадлежат модели, но управляемое поле не сохраняет их между размонтированием компонента. Для долгоживущего поля используйте модель.

### 2.1. Редактирование таблицы

`EmbeddedJsonField` отображает документ таблицей-деревом и вносит минимальную правку в исходный текст. Это сохраняет комментарии и форматирование формата, где они есть, а также порядок нетронутых полей. Поддерживается:

- редактирование значений, ключей и типов в ячейках; `Enter`/`F2` начинают правку, `Tab` переводит к соседнему полю, `Delete` удаляет, `Insert` добавляет;
- разворачивание и сворачивание узлов, `Expand all`/`Collapse all`, перемещение элементов и краткое представление значений;
- `Undo`/`Redo`, сообщения об ошибках с позицией и отказ от замены текста на синтаксически невалидный;
- элементы управления и режимы: `readOnly` разрешает просмотр, но запрещает правки; `disabled` отключает поле; `error`/`helperText` показывают состояние формы; `maxHeight`, `defaultDepth`, `columns` управляют размерами и представлением;
- внешняя проверка по `schema`, обработчики `onBlur`, `onError`, `onActiveChange`, `onShowText`, `textViewRef`, а также опции `hideUndoRedo`, `hideExpandCollapse`.

`format="auto"` определяет формат автоматически с учётом зарегистрированного backend; `format="json"`/`"yaml"` задаёт формат явно. Для `schema` можно передать JSON/YAML-строку или объект; ошибки данных и синтаксиса показываются вместе с позицией. `defaultDepth={0}` оставляет дерево свёрнутым. `confirm` позволяет заменить стандартный запрос подтверждения при удалении или смене типа с потерей данных. `readOnly` — именно запрет редактирования, а не удаление данных; `disabled` делает поле недоступным для взаимодействия.

### 2.2. Модель, правки и интеграция со страницей

Модель `EditorModel` — источник текста документа, состояния узлов и истории. Она создаётся через `createEditor({ text, format, schema, defaultDepth, yamlParser })`. У модели есть `text`, `valid`, `subscribe(listener)` для реакции на изменения и `setText(nextText, options)` для программной замены текста. `setText` — способ обновить документ извне. Опция `{ record: false }` меняет текст без добавления шага в историю отмены. `subscribe()` возвращает функцию отписки; её следует вызывать при размонтировании или смене модели. Поскольку таблица, текстовый вид и диаграмма работают с одной моделью, Undo/Redo и координация видов общие.

Если нужно показать ещё и исходный текст, можно читать `editor.text` по подписке. Это отдельный `useState` в приложении, а не свойство `EmbeddedJsonField` — если передать такой `useState` обратно в поле как управляемый `value`, получится второй канал состояния. Для работы с моделью лучше передавать сам `editor`.

## 3. Модальные окна и поля-триггеры

### 3.1. `JsonFieldDialog`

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

Диалог принимает `open`, `value`, `onChange`, `onClose` и опциональные `title`, `width`, `height`. При открытии он создаёт временную модель из текущего `value`. Кнопка «Применить / Apply» передаёт изменённый текст наружу и оставляет окно открытым; «OK» сохраняет и закрывает; «Отмена / Cancel», `Esc` и щелчок по фону закрывают без сохранения. Пока документ невалиден, Apply и OK недоступны. В `readOnly` доступно только закрытие. При закрытии фокус возвращается на элемент, который открыл окно; `Tab` остаётся внутри диалога. `autoDark` включает следование системной тёмной теме. Остальные свойства поля, например `allowTextToggle`, `textRenderer` и `locale`, могут передаваться диалогу как общие настройки встроенного редактора.

### 3.2. `JsonFieldTrigger`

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

`JsonFieldTrigger` — однострочное представление или кнопка для открытия редактора. В строке показаны формат и количество строк (например, `JSON · lines: 1342`). `mode="inline"` раскрывает таблицу под строкой, `mode="dialog"` открывает её в модальном окне. Компонент принимает `value`, `onChange`, `label`, `mode`, `title`, `width`, `height`, `readOnly`, `disabled`, `buttonLabel`, `editor`, `fieldProps`, `textViewRef`, `className`. Через `fieldProps` передавайте настройки вложенного `EmbeddedJsonField`, включая `defaultDepth`, `locale` и т.д. Если в `fieldProps` передан `format="yaml"`, YAML-бэкенд всё равно должен быть зарегистрирован заранее. У экземпляра доступен `ref` с `open()` и `close()` для программного управления. В MUI-приложении этот компонент можно использовать рядом с полями MUI.

## 4. YAML и другие текстовые форматы

YAML поставляется отдельной точкой входа. **Импортируйте/регистрируйте её до первого рендера YAML-поля.** Без YAML-импорта `format="auto"` разбирает содержимое как JSON.

```ts
import { createYamlEditor } from '@mdy-json-editor/web-embed/yaml';
import { EmbeddedJsonField } from '@mdy-json-editor/web-embed';

const yamlModel = createYamlEditor({ text: 'name: demo\n', defaultDepth: 0 });
<EmbeddedJsonField editor={yamlModel} format="yaml" />;
```

Тот же импорт побочно регистрирует YAML для `createEditor` и `EmbeddedJsonField`. Либо пишите `format="yaml"` у управляемого поля:

```tsx
import '@mdy-json-editor/web-embed/yaml';

<EmbeddedJsonField value={yamlText} onChange={setYamlText} format="yaml" />;
```

`createYamlEditor()` возвращает ту же модель документа `EditorModel`, что и `createEditor()`, включая `text`, `subscribe()` и `setText()`, но с YAML-поддержкой. При редактировании поддерживается сохранение комментариев/отступов YAML-бэкенда. Алиасы YAML и ключи слияния `<<` следует рассматривать как просмотр в текущей версии, а не как обещание сохранять их при любой правке.

JSONC/JSON-комментарии и порядок ключей поддерживаются JSON-бэкендом. Для кастомного синтаксического backend можно передать `yamlParser` в свойства поля/модели; быстрые альтернативные YAML-парсеры в текущей версии недоступны как отдельная пользовательская настройка.

## 5. Текстовый редактор `CodeEditor`

```tsx
import { CodeEditor } from '@mdy-json-editor/web-embed/text';
import '@mdy-json-editor/web-embed/styles.css';

<CodeEditor editor={model} readOnly={readOnly} debounceMs={200} ariaLabel="Document source" />;
```

`CodeEditor` работает с моделью `EditorModel`, а не со строкой `value`. Он даёт редактирование текста с подсветкой JSON/YAML, номерами строк, сворачиванием и отметками ошибок. Свойства: `editor`, `readOnly`, `debounceMs`, `className`, `ariaLabel`. `debounceMs` задаёт задержку после ввода перед передачей текста модели. Компонент доступен как отдельная точка входа: его CodeMirror-зависимости нужно установить в приложение, они не входят в основной `web-embed`.

Внутри `EmbeddedJsonField` можно включить переключение на собственный текстовый вид: `allowTextToggle` вместе с `textRenderer={editor => <CodeEditor editor={editor} />}`. Это встроенный режим представления, а не обязательное отдельное поле. Для простого просмотра `CodeEditor` подходит `readOnly`; для редактирования ему нужна та же модель, что и таблице. Текстовый вид доступен и в поле, и в диалоге UI/MUI, если его свойства переданы этим компонентам.

## 6. Локализация

Язык по умолчанию — русский, независимо от языка браузера. Отдельные подписи можно перевести на одном компоненте, передав `locale` и `messages`; полностью или частично.

```tsx
<EmbeddedJsonField
  value={text}
  onChange={setText}
  locale="de"
  messages={{ de: { 'field.documentType': 'Dokumenttyp' } }}
/>;
```

`locale` — код языка (строка), `messages` — частичный словарь для этого языка. Недостающие ключи берутся из русского словаря. Для всего дерева компонентов оберните его в `I18nProvider` (основной экспорт UI или `/web-embed/dialog`):

```tsx
import { en, registerLocale } from '@mdy-json-editor/web-embed';
import { I18nProvider } from '@mdy-json-editor/web-embed/dialog';

registerLocale('fr', { ...en, 'field.documentType': 'Type de document' });
<I18nProvider locale="fr">
  <EmbeddedJsonField value={text} onChange={setText} />
</I18nProvider>;
```

`registerLocale(code, messages)` регистрирует полный словарь в реестре; его нужно вызвать до рендера соответствующих полей. `messages` и `locale` — React-пропсы, не поля JSON-документа. Провайдер не переводит значения документа и ключи JSON/JSON Schema: речь идёт о подписях компонентов, кнопках, подсказках, ошибках и доступных названиях. `I18nProvider` также принимает `fallback` для базы словаря.

## 7. Дизайн JSON Schema: `SchemaDiagram`

`SchemaDiagram` входит в `@mdy-json-editor/ui`; основной вход `web-embed` диаграмму не содержит. Компонент визуализирует JSON Schema как Design View и редактирует её через ту же модель:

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

Основные возможности:

- граф-схема с карточками узлов и связями, дерево полей/структуры, типы, ограничения, описания и значения по умолчанию;
- инспектор выбранного узла: изменение типа, `title`/`description`, `required`/occurrence, ограничений, `enum`, `examples`, `const`, композиций `allOf`/`anyOf`/`oneOf`, добавление свойств и `items`, удаление и переименование;
- `Specified` у свойства или определения — признак включения в JSON: снятие убирает элемент из документа, сохраняет его параметры в снимке текущей сессии и показывает неактивную карточку; возврат флага восстанавливает элемент. Снимок не записывается в файл и не переживает перезагрузку страницы;
- переключение версии JSON Schema (`draft-07`, `2019-09`, `2020-12`), режимы Tree/Table, загрузка и обновление внешних JSON/YAML-схем для `$ref`;
- настройки размеров/отступов, отображения деталей, описаний, placeholders и профили `Default`/`Compact`/`Detailed`;
- панорамирование, масштаб, Fit to screen, поиск и экспорт SVG.

Компонент принимает модель `editor` и `height`; внешний вид и файловые действия подключаются пропсами: `settings` и `onSettingsChange` для контролируемых настроек, `onLoadProfile`/`onSaveProfile` (JSON профиля), `onAddExternalSchema`/`onRefreshExternalSchema` (внешний JSON/YAML), `onShowText` (переход к позиции), `onExportSvg`, `onError`, `readOnly`, `locale`, `messages`. Эти обработчики реализует приложение: библиотека не открывает файловые диалоги самостоятельно. Для JSON Schema с поддерживаемой версией правки идут в модель; OpenAPI и неподдерживаемые версии показываются только для просмотра, а пользователь может выбрать поддерживаемую версию. Раскладка и граф доступны и в ядре через `buildSchemaGraph`/`layoutSchemaGraph`, если нужна собственная визуализация.

## 8. MUI-адаптер

Пакет `@mdy-json-editor/mui` предоставляет MUI-обёртки и должно использоваться внутри `ThemeProvider` приложения. MUI и Emotion не становятся обязательными для не-MUI версии библиотеки.

```tsx
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { JsonTextField, JsonInputDialog } from '@mdy-json-editor/mui';

const theme = createTheme({ palette: { mode: 'light' } });
<ThemeProvider theme={theme}>
  <JsonTextField label="Configuration" value={text} onChange={setText} size="small" />
  <JsonInputDialog value={text} onChange={setText} buttonLabel="Open configuration dialog" />
</ThemeProvider>;
```

**`JsonTextField`** отображается как `TextField`: однострочная сводка формата/числа строк и кнопка в поле открывают таблицу редактора в диалоге. Принимает `value`, `onChange`, `label`, `helperText`, `error`, `readOnly`, `disabled`, `required`, `onBlur`, `dialogTitle`, `size`, `fullWidth`, `className`, а также `editor` и пропсы поля. В `readOnly` открывается только просмотр. **`JsonInputDialog`** — отдельная кнопка для `JsonFieldDialog`; принимает `value`, `onChange`, `title`, `buttonLabel`, `viewButtonLabel`, `variant`, `size`, `disabled`, `readOnly` и остальные свойства диалога. Кнопки внутри диалога работают так же: Apply сохраняет и оставляет открытым, OK сохраняет и закрывает, Cancel/Esc отменяют. **`useJteThemeVars()` / `themeVars(theme)`** передают тему MUI в CSS-переменные `--jte-*`.

Для поля с inline-редактором можно использовать `JsonFieldTrigger` из `@mdy-json-editor/ui` или `@mdy-json-editor/web-embed/dialog`: кнопка так же открывает таблицу под полем. Можно расположить `JsonTextField` внутри `Drawer` и работать с тем же состоянием, что и остальные поля. Переключение `mode` в теме MUI меняет палитру контролов; режим только чтения блокирует правки. Состояния открытия диалогов, редактирования и размещения в `Drawer` реализует приложение.

## 9. Темы, стили и встраивание

Стили подключаются один раз: `@mdy-json-editor/web-embed/styles.css` для web-embed (там находятся и стили диалога/триггера) либо `@mdy-json-editor/ui/styles.css` для UI. Готовые темы: `@mdy-json-editor/web-embed/styles/light.css` и `/styles/dark.css` (аналоги есть в UI). По умолчанию светлая. Тема применяется атрибутом контейнера `data-jte-theme="light"` или `"dark"`; тёмную можно задать и классом `jte-theme-dark`.

```tsx
<div data-jte-theme="dark">
  <EmbeddedJsonField editor={model} />
</div>
```

Для собственной темы переопределите CSS-переменные `--jte-fg`, `--jte-bg`, `--jte-border`, `--jte-accent`, `--jte-on-accent`, `--jte-head-bg`, `--jte-hover`, `--jte-active` и связанные переменные на контейнере. Поле, таблица, диалог, подсветка и диаграмма используют эти переменные, а не зашитые цвета. У встроенного поля флаг `autoDark` включает следование системной цветовой схеме; без него системная тёмная тема не выбирается автоматически. Встроив библиотеку в обычную веб-страницу, берите `@mdy-json-editor/web-embed` (минимум зависимостей), `@mdy-json-editor/ui/embedded-json-field` (поле без диаграммы и CodeMirror) или полный `@mdy-json-editor/ui` с диаграммой. YAML, диалог и CodeMirror в web-embed подключаются отдельными entry.

## 10. Ограничения и рекомендации

- Храните документ в одной модели (`createEditor`/`createYamlEditor`), если нескольким видам нужны общие состояния, история Undo/Redo и программные обновления. Управляемые `value`/`onChange` подходят для простой формы с внешним состоянием.
- Не используйте `text` из подписки как параллельный управляемый `value` для того же поля: таблица работает с `editor`. Для программного изменения модели вызовите `model.setText()`, а не редактируйте строку копии.
- `CodeEditor` требует установленных CodeMirror-зависимостей; `SchemaDiagram` импортируется из полного `@mdy-json-editor/ui`, а не из основного `web-embed`.
- `Specified`-снимки, внешние схемы в диаграмме и настройки профилей в памяти действуют в текущей сессии; для постоянного хранения используйте свои обработчики/модель.
- Для MUI используйте `ThemeProvider`; не-MUI приложения продолжают работать с `@mdy-json-editor/ui` или `@mdy-json-editor/web-embed` без пакетов MUI и Emotion.

## 11. Где посмотреть примеры

Веб-демо — только визуальная демонстрация библиотечного API. После `npm run dev:web` доступны [русская веб-страница](<../examples/web/index-ru.html>), [английская веб-страница](<../examples/web/index.html>), [русский MUI-пример](<../examples/web/mui-ru.html>) и [английский MUI-пример](<../examples/web/mui.html>). Для запуска без сервера выполните `npm run build:web`: готовые HTML открываются с диска. На веб-страницах управляемое поле, модели, YAML, CodeMirror, локализация, `JsonFieldTrigger`/`JsonFieldDialog` и `SchemaDiagram` показаны отдельными раскрываемыми карточками; MUI-страница демонстрирует адаптеры, `Drawer` и темы. Исходники этих примеров находятся в `examples/web/src/`.

## 12. Проверка перед подключением

1. Установите зависимости приложения и соберите нужные пакеты (`npm run build:ui`, `npm run build:web-embed`, `npm run build:mui` либо полный `npm run build`).
2. Импортируйте только выбранные точки входа и подключите их CSS. Для YAML загружайте YAML-entry до первого рендера YAML-поля.
3. Создайте поле с `value`/`onChange` или с моделью; проверьте правку значения, отмену, ошибку и режим `readOnly`.
4. Добавьте диалог и проверьте Apply/OK/Cancel; включите `SchemaDiagram` только для JSON Schema и проверьте редактирование и сохранение состояния. Для перевода задайте `locale`/`messages` или `I18nProvider`.
5. Для MUI оберните компоненты в `ThemeProvider` и переключите светлую/тёмную тему. Для кастомной темы проверьте важные вам элементы через `--jte-*`.
