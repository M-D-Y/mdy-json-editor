// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// Тесты Design View: редактирование на диаграмме и в инспекторе, Overview,
// настройки отображения, Specified, внешние схемы и общая история.

import { describe, expect, it, vi } from '@jest/globals';
import { act, fireEvent, render, screen, waitFor, within } from './test-rtl.js';
import { createEditor, type EditorModel } from '@mdy-json-editor/core';
import { SchemaDiagram, type SchemaDiagramProps } from './SchemaDiagram.js';

const DRAFT7 = 'http://json-schema.org/draft-07/schema#';

function parsed(editor: EditorModel): any {
  return JSON.parse(editor.text);
}

function mount(text: string, props: Partial<SchemaDiagramProps> = {}) {
  const editor = createEditor({ text });
  const result = render(<SchemaDiagram editor={editor} {...props} />);
  // Все группы по умолчанию свёрнуты: для проверок вложенных элементов раскрываем их.
  expandAll(result.container);
  return { editor, ...result };
}

/** Кликает по всем кнопкам «+» (свёрнутые группы), пока есть что раскрывать. */
function expandAll(container: HTMLElement): void {
  let guard = 0;
  for (;;) {
    const plus = Array.from(container.querySelectorAll('.jte-schema-collapse')).find(
      button => button.textContent?.trim() === '+',
    );
    if (!plus || guard++ > 400) break;
    fireEvent.click(plus);
  }
}

function cardByName(container: HTMLElement, name: string): Element | undefined {
  return Array.from(container.querySelectorAll('.jte-schema-node')).find(node => {
    const text = node.querySelector('.jte-schema-name')?.textContent;
    return text === name || text === `${name} *` || Boolean(text?.startsWith(`${name} `));
  });
}

function selectCard(container: HTMLElement, name: string): Element {
  let card = cardByName(container, name);
  // Вложенный узел мог остаться свёрнутым (например, после Undo/Redo) — раскроем группы.
  if (!card) {
    expandAll(container);
    card = cardByName(container, name);
  }
  if (!card) throw new Error(`Card not found: ${name}`);
  fireEvent.click(card);
  return card;
}

function commit(input: HTMLElement, value: string): void {
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
}

function panel(): HTMLElement {
  return screen.getByRole('complementary', { name: 'Node properties' });
}

describe('Design View placeholder', () => {
  it('adds properties and items from placeholders and selects the new block', () => {
    const { editor, container } = mount(JSON.stringify({ $schema: DRAFT7, type: 'object' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Property' }));
    expect(parsed(editor).properties).toEqual({ property1: { type: 'string' } });
    expect(panel().textContent).toContain('property1');
    // Новый контейнер свёрнут по умолчанию — у его карточки есть «+», после раскрытия снова виден плейсхолдер.
    expect(container.querySelectorAll('.jte-schema-placeholder').length).toBe(0);
    expandAll(container);
    fireEvent.click(screen.getByRole('button', { name: 'Add Property' }));
    expect(Object.keys(parsed(editor).properties)).toEqual(['property1', 'property2']);
    expect(container.querySelectorAll('.jte-schema-placeholder').length).toBeGreaterThan(0);

    const array = mount(JSON.stringify({ $schema: DRAFT7, type: 'array' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Items' }));
    expect(parsed(array.editor).items).toEqual({ type: 'string' });
    expect(screen.queryByRole('button', { name: 'Add Items' })).toBeNull();
  });

  it('hides placeholders for an unsupported version until a supported one is chosen', () => {
    const { editor, container } = mount(
      JSON.stringify({ $schema: 'http://json-schema.org/draft-04/schema#', type: 'object' }),
    );
    expect(container.querySelectorAll('.jte-schema-placeholder').length).toBe(0);
    expect(screen.getByRole('status').textContent).toMatch(/not supported/);
    const version = screen.getByLabelText('Document Schema Version') as HTMLSelectElement;
    expect(version.disabled).toBe(false);
    expect(version.value).toBe('');
    fireEvent.change(version, { target: { value: 'draft-07' } });
    expect(parsed(editor).$schema).toBe(DRAFT7);
    expect(container.querySelectorAll('.jte-schema-placeholder').length).toBeGreaterThan(0);
  });
});

describe('Design View inspector', () => {
  it('changing Type updates JSON, card and constraints; incompatible keys are kept', () => {
    const { editor, container } = mount(
      JSON.stringify({
        $schema: DRAFT7,
        type: 'object',
        properties: { value: { type: 'string', minLength: 2 } },
      }),
    );
    selectCard(container, 'value');
    expect(screen.getByLabelText('Min Length')).toBeTruthy();
    const type = screen.getByLabelText('Type') as HTMLSelectElement;
    fireEvent.change(type, { target: { value: 'array' } });
    expect(parsed(editor).properties.value.type).toBe('array');
    expect(screen.queryByLabelText('Min Length')).toBeNull();
    expect(screen.getByLabelText('Min Items')).toBeTruthy();
    expect(cardByName(container, 'value')?.textContent).toContain('array');

    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'string' } });
    expect((screen.getByLabelText('Min Length') as HTMLInputElement).value).toBe('2');
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'number' } });
    expect(screen.getByLabelText('Exclusive Minimum')).toBeTruthy();
    expect(screen.getByLabelText('Multiple Of')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'boolean' } });
    expect(screen.queryByLabelText('Minimum')).toBeNull();
    expect(screen.queryByLabelText('Min Length')).toBeNull();
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'any' } });
    expect(parsed(editor).properties.value.type).toBeUndefined();
    expect(parsed(editor).properties.value.minLength).toBe(2);
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'object' } });
    expect(parsed(editor).properties.value.type).toBe('object');
    expect(cardByName(container, 'value')?.textContent).toContain('object');
    expect(container.querySelectorAll('.jte-schema-placeholder').length).toBeGreaterThanOrEqual(2);
  });

  it('commits constraints with validation and shows them on the card', () => {
    const { editor, container } = mount(
      JSON.stringify({ $schema: DRAFT7, type: 'object', properties: { value: { type: 'string' } } }),
    );
    selectCard(container, 'value');
    commit(screen.getByLabelText('Min Length'), '1');
    expect(parsed(editor).properties.value.minLength).toBe(1);
    expect(cardByName(container, 'value')?.textContent).toContain('1 <= length');
    commit(screen.getByLabelText('Pattern'), '^[a-z]+$');
    expect(parsed(editor).properties.value.pattern).toBe('^[a-z]+$');
    expect(cardByName(container, 'value')?.textContent).toContain('pattern: ^[a-z]+$');

    commit(screen.getByLabelText('Min Length'), '-1');
    expect(screen.getByRole('alert').textContent).toContain('keyword-not-integer');
    expect(parsed(editor).properties.value.minLength).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.queryByRole('alert')).toBeNull();

    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'number' } });
    commit(screen.getByLabelText('Minimum'), '0');
    commit(screen.getByLabelText('Exclusive Minimum'), '1.5');
    commit(screen.getByLabelText('Multiple Of'), '2');
    expect(parsed(editor).properties.value).toMatchObject({ minimum: 0, exclusiveMinimum: 1.5, multipleOf: 2 });
    expect(cardByName(container, 'value')?.textContent).toContain('multipleOf 2');
    expect(cardByName(container, 'value')?.textContent).toContain('> 1.5');

    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'array' } });
    fireEvent.click(screen.getByLabelText('Unique Items'));
    expect(parsed(editor).properties.value.uniqueItems).toBe(true);
    fireEvent.change(screen.getByLabelText('Additional Items'), { target: { value: 'forbidden' } });
    expect(parsed(editor).properties.value.additionalItems).toBe(false);
    fireEvent.change(screen.getByLabelText('Additional Items'), { target: { value: 'allowed' } });
    expect(parsed(editor).properties.value.additionalItems).toBeUndefined();

    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'object' } });
    fireEvent.change(screen.getByLabelText('Additional Properties'), { target: { value: 'forbidden' } });
    expect(parsed(editor).properties.value.additionalProperties).toBe(false);
    commit(screen.getByLabelText('Min Properties'), '1');
    expect(parsed(editor).properties.value.minProperties).toBe(1);
  });

  it('edits Details, Required/Optional and deletes properties', () => {
    const { editor, container } = mount(
      JSON.stringify({
        $schema: DRAFT7,
        type: 'object',
        required: ['name'],
        properties: {
          name: { type: 'string', title: 'Old', description: 'Old description', default: 'x', $id: 'old' },
        },
      }),
    );
    selectCard(container, 'name');
    expect(cardByName(container, 'name')?.classList.contains('jte-schema-required')).toBe(true);
    const occurrence = screen.getByLabelText('Occurrence') as HTMLSelectElement;
    expect(occurrence.value).toBe('required');
    fireEvent.change(occurrence, { target: { value: 'optional' } });
    expect(parsed(editor).required).toBeUndefined();
    expect(cardByName(container, 'name')?.classList.contains('jte-schema-optional')).toBe(true);
    fireEvent.change(screen.getByLabelText('Occurrence'), { target: { value: 'required' } });
    expect(parsed(editor).required).toEqual(['name']);

    commit(screen.getByLabelText('Name'), 'fullName');
    expect(parsed(editor).properties.fullName).toBeTruthy();
    expect(parsed(editor).properties.name).toBeUndefined();
    expect(parsed(editor).required).toEqual(['fullName']);
    expect(panel().textContent).toContain('fullName');
    expect(cardByName(container, 'fullName')).toBeTruthy();

    commit(screen.getByLabelText('Title'), 'New title');
    expect(parsed(editor).properties.fullName.title).toBe('New title');
    commit(screen.getByLabelText('Description'), 'New description');
    expect(parsed(editor).properties.fullName.description).toBe('New description');
    commit(screen.getByLabelText('Default'), 'abc');
    expect(parsed(editor).properties.fullName.default).toBe('abc');
    commit(screen.getByLabelText('Id'), 'urn:new');
    expect(parsed(editor).properties.fullName.$id).toBe('urn:new');
    commit(screen.getByLabelText('Reference'), '#/definitions/Other');
    expect(parsed(editor).properties.fullName.$ref).toBe('#/definitions/Other');

    selectCard(container, 'fullName');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(parsed(editor).properties?.fullName).toBeUndefined();
    expect(parsed(editor).required).toBeUndefined();
    expect(screen.queryByRole('complementary', { name: 'Node properties' })).toBeNull();
    expect(editor.undo()).toBe(true);
    expect(parsed(editor).properties.fullName).toBeTruthy();
  });

  it('keeps user-defined metadata when editing neighbors', () => {
    const { editor, container } = mount(
      JSON.stringify({
        $schema: DRAFT7,
        type: 'object',
        'x-custom': { keep: true },
        properties: { a: { type: 'string', 'x-note': 'keep me' }, b: { type: 'integer' } },
      }),
    );
    selectCard(container, 'a');
    fireEvent.click(screen.getByLabelText('Specified'));
    expect(parsed(editor).properties.a).toBeUndefined();
    expect(parsed(editor)['x-custom']).toEqual({ keep: true });
    expect(parsed(editor).properties.b).toEqual({ type: 'integer' });
    expect(parsed(editor).$schema).toBe(DRAFT7);
  });

  it('adds and edits facets and compositions', () => {
    const { editor, container } = mount(
      JSON.stringify({ $schema: DRAFT7, type: 'object', properties: { value: { type: 'string' } } }),
    );
    selectCard(container, 'value');
    const addSelect = () => screen.getByLabelText('Add additional parameter') as HTMLSelectElement;
    fireEvent.change(addSelect(), { target: { value: 'enum' } });
    expect(parsed(editor).properties.value.enum).toEqual(['value']);
    commit(screen.getByLabelText('Enum'), 'a, b');
    expect(parsed(editor).properties.value.enum).toEqual(['a', 'b']);

    fireEvent.change(addSelect(), { target: { value: 'const' } });
    expect(parsed(editor).properties.value.const).toBe('value');
    commit(screen.getByLabelText('Const'), '"fixed"');
    expect(parsed(editor).properties.value.const).toBe('fixed');

    fireEvent.change(addSelect(), { target: { value: 'examples' } });
    expect(parsed(editor).properties.value.examples).toEqual(['example']);
    commit(screen.getByLabelText('Examples'), '["one", 2]');
    expect(parsed(editor).properties.value.examples).toEqual(['one', 2]);
    commit(screen.getByLabelText('Examples'), '[bad');
    expect(screen.getByRole('alert').textContent).toContain('invalid-json');
    expect(parsed(editor).properties.value.examples).toEqual(['one', 2]);

    fireEvent.change(addSelect(), { target: { value: 'allOf' } });
    expect(parsed(editor).properties.value.allOf).toEqual([{}]);
    fireEvent.click(screen.getByRole('button', { name: 'Add allOf branch' }));
    expect(parsed(editor).properties.value.allOf).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Remove allOf branch' }));
    expect(parsed(editor).properties.value.allOf).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Remove allOf branch' }));
    expect(parsed(editor).properties.value.allOf).toBeUndefined();
  });

  it('clearing Details and Constraints fields removes keys from JSON', () => {
    const { editor, container } = mount(
      JSON.stringify({
        $schema: DRAFT7,
        type: 'object',
        properties: {
          value: {
            type: 'string',
            title: 'Title',
            description: 'Description',
            minLength: 1,
            pattern: '^a',
            default: 'x',
            enum: ['a'],
            examples: ['e'],
            const: 'c',
          },
        },
      }),
    );
    selectCard(container, 'value');
    for (const label of ['Title', 'Description', 'Min Length', 'Pattern', 'Default', 'Enum', 'Examples', 'Const']) {
      commit(screen.getByLabelText(label), '');
    }
    expect(parsed(editor).properties.value).toEqual({ type: 'string' });
  });

  it('asks for confirmation before deleting a block with nested data', () => {
    const { editor, container } = mount(
      JSON.stringify({
        $schema: DRAFT7,
        type: 'object',
        properties: {
          parent: { type: 'object', properties: { child: { type: 'string' } } },
        },
      }),
    );
    selectCard(container, 'parent');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(parsed(editor).properties.parent).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(parsed(editor).properties.parent).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));
    expect(parsed(editor).properties?.parent).toBeUndefined();
    expect(parsed(editor).properties).toBeUndefined();
  });
});

describe('Design View Specified', () => {
  it('hides a property as an inactive card with its snapshot and restores it', () => {
    const { editor, container } = mount(
      JSON.stringify({
        $schema: DRAFT7,
        type: 'object',
        required: ['name'],
        properties: {
          name: { type: 'string', minLength: 3, description: 'User name' },
          age: { type: 'integer' },
        },
      }),
    );
    selectCard(container, 'name');
    fireEvent.click(screen.getByLabelText('Specified'));
    expect(parsed(editor).properties.name).toBeUndefined();
    expect(parsed(editor).required).toBeUndefined();
    expect(parsed(editor).properties.age).toBeTruthy();
    const ghost = container.querySelector('.jte-schema-inactive');
    expect(ghost?.textContent).toContain('name');
    expect(panel().textContent).toMatch(/inactive/i);
    expect(panel().textContent).toContain('3');
    const checkbox = screen.getByLabelText('Specified') as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    fireEvent.click(checkbox);
    expect(parsed(editor).properties.name).toEqual({ type: 'string', minLength: 3, description: 'User name' });
    expect(parsed(editor).required).toEqual(['name']);
    expect(container.querySelector('.jte-schema-inactive')).toBeNull();
    expect((screen.getByLabelText('Specified') as HTMLInputElement).checked).toBe(true);
  });

  it('hides definitions and follows Undo/Redo of the shared history', () => {
    const { editor, container } = mount(
      JSON.stringify({
        $schema: DRAFT7,
        type: 'object',
        properties: { pet: { $ref: '#/definitions/Pet' } },
        definitions: {
          Pet: { type: 'object', properties: { petName: { type: 'string' } } },
          Unused: { type: 'string', title: 'Unused definition' },
        },
      }),
    );
    selectCard(container, 'Unused');
    expect(screen.queryByLabelText('Occurrence')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Specified'));
    expect(parsed(editor).definitions.Unused).toBeUndefined();
    expect(parsed(editor).definitions.Pet).toBeTruthy();
    expect(panel().textContent).toMatch(/inactive/i);

    act(() => {
      expect(editor.undo()).toBe(true);
    });
    expect(parsed(editor).definitions.Unused).toBeTruthy();
    expect(container.querySelector('.jte-schema-inactive')).toBeNull();
    act(() => {
      expect(editor.redo()).toBe(true);
    });
    expect(parsed(editor).definitions.Unused).toBeUndefined();
    expect(container.querySelector('.jte-schema-inactive')?.textContent).toContain('Unused');
    fireEvent.click(screen.getByLabelText('Specified'));
    expect(parsed(editor).definitions.Unused).toEqual({ type: 'string', title: 'Unused definition' });
  });

  it('hides and restores a definition that is referenced by $ref', () => {
    const { editor, container } = mount(
      JSON.stringify({
        $schema: DRAFT7,
        type: 'object',
        properties: { pet: { $ref: '#/definitions/Pet' } },
        definitions: {
          Pet: { type: 'object', properties: { petName: { type: 'string' } } },
          Unused: { type: 'object' },
        },
      }),
    );
    expect(Array.from(container.querySelectorAll('.jte-schema-name')).map(e => e.textContent)).toContain('petName');
    const overview = screen.getByRole('complementary', { name: 'Schema overview' });
    fireEvent.click(within(overview).getByRole('button', { name: 'Pet' }));
    expect(panel().textContent).toContain('Pet');
    fireEvent.click(screen.getByLabelText('Specified'));
    expect(parsed(editor).definitions.Pet).toBeUndefined();
    expect(parsed(editor).definitions.Unused).toBeTruthy();
    expect(parsed(editor).properties.pet.$ref).toBe('#/definitions/Pet');
    expect(container.querySelector('.jte-schema-inactive')?.textContent).toContain('Pet');
    fireEvent.click(screen.getByLabelText('Specified'));
    expect(parsed(editor).definitions.Pet).toEqual({ type: 'object', properties: { petName: { type: 'string' } } });
    expect(container.querySelector('.jte-schema-inactive')).toBeNull();
  });

  it('does not offer Specified for the root but updates text through a shared history', () => {
    const { editor, container } = mount(
      JSON.stringify({ $schema: DRAFT7, type: 'object', properties: { value: { type: 'string' } } }),
      { onShowText: jest.fn() },
    );
    fireEvent.click(container.querySelector('.jte-schema-group-label')!);
    expect(screen.queryByLabelText('Specified')).toBeNull();
    commit(screen.getByLabelText('Title'), 'Root title');
    expect(parsed(editor).title).toBe('Root title');
    act(() => {
      expect(editor.undo()).toBe(true);
    });
    expect(parsed(editor).title).toBeUndefined();
    act(() => {
      expect(editor.redo()).toBe(true);
    });
    expect(parsed(editor).title).toBe('Root title');
  });
});

describe('Design View Overview', () => {
  const SCHEMA = JSON.stringify({
    $schema: DRAFT7,
    type: 'object',
    title: 'Root schema',
    properties: { pet: { $ref: '#/definitions/Pet' } },
    definitions: {
      Pet: {
        type: 'object',
        title: 'Pet title',
        description: 'Pet description',
        properties: { petName: { type: 'string' } },
      },
      Unused: { type: 'string' },
    },
    resourceDefinitions: {
      Resource: { type: 'object', properties: { resourceName: { type: 'string' } } },
    },
  });

  it('shows Overview sections, navigates definitions and switches version and Table mode', () => {
    const { editor, container } = mount(SCHEMA);
    const overview = screen.getByRole('complementary', { name: 'Schema overview' });
    expect(within(overview).getByText('definitions')).toBeTruthy();
    expect(within(overview).getByText('resourceDefinitions')).toBeTruthy();
    expect(within(overview).getByText('External Schemas')).toBeTruthy();

    fireEvent.click(within(overview).getByRole('button', { name: 'Unused' }));
    expect(panel().textContent).toContain('Unused');
    fireEvent.click(within(overview).getByRole('button', { name: 'Resource' }));
    expect(panel().textContent).toContain('Resource');

    const version = screen.getByLabelText('Document Schema Version') as HTMLSelectElement;
    expect(version.value).toBe('draft-07');
    fireEvent.change(version, { target: { value: '2020-12' } });
    expect(parsed(editor).$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(parsed(editor).definitions.Pet).toBeTruthy();
    expect(parsed(editor).resourceDefinitions.Resource).toBeTruthy();

    fireEvent.click(within(overview).getByRole('button', { name: 'Table' }));
    const table = within(overview).getByRole('table', { name: 'Definitions overview' });
    expect(table.textContent).toContain('Pet');
    expect(table.textContent).toContain('Unused');
    expect(table.textContent).toContain('Resource');
    expect(table.textContent).toContain('Pet title');
    expect(table.textContent).toContain('string');
    fireEvent.click(within(table).getByRole('button', { name: 'Unused' }));
    expect(panel().textContent).toContain('Unused');
    expect(container.querySelector('.jte-schema-node')).toBeTruthy();

    fireEvent.click(within(overview).getByRole('button', { name: 'Tree' }));
    expect(within(overview).getByText('External Schemas')).toBeTruthy();
  });

  it('attaches an external schema, resolves its $ref and refreshes the file', async () => {
    const mainText = JSON.stringify({
      $schema: DRAFT7,
      type: 'object',
      properties: { address: { $ref: 'common.json#/definitions/Address' } },
    });
    const externalText = JSON.stringify({
      definitions: {
        Address: { type: 'object', properties: { city: { type: 'string' } } },
      },
    });
    const onAddExternalSchema = jest.fn().mockResolvedValue({ name: 'common.json', path: 'C:/schemas/common.json', text: externalText });
    const onRefreshExternalSchema = jest.fn().mockResolvedValue({
      name: 'common.json',
      text: JSON.stringify({ definitions: { Address: { type: 'object', properties: { town: { type: 'string' } } } } }),
    });
    const { container } = mount(mainText, { onAddExternalSchema, onRefreshExternalSchema });
    const overview = screen.getByRole('complementary', { name: 'Schema overview' });
    expect(overview.textContent).toContain('common.json#/definitions/Address');
    expect(Array.from(container.querySelectorAll('.jte-schema-name')).map(e => e.textContent)).not.toContain('city');

    fireEvent.click(within(overview).getByRole('button', { name: 'Add New Schema' }));
    await waitFor(() => expect(onAddExternalSchema).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(within(overview).getByText('common.json')).toBeTruthy());
    expect(Array.from(overview.querySelectorAll('.jte-schema-external-ref')).length).toBe(0);
    expandAll(container);
    expect(Array.from(container.querySelectorAll('.jte-schema-name')).map(e => e.textContent)).toContain('city');

    fireEvent.click(within(overview).getByRole('button', { name: 'Refresh common.json' }));
    await waitFor(() => expect(onRefreshExternalSchema).toHaveBeenCalledWith('common.json', 'C:/schemas/common.json'));
    expandAll(container);
    await waitFor(() =>
      expect(Array.from(container.querySelectorAll('.jte-schema-name')).map(e => e.textContent)).toContain('town'),
    );
  });

  it('keeps OpenAPI diagrams read-only', () => {
    const openapi = JSON.stringify({
      openapi: '3.0.3',
      info: { title: 'Pets', version: '1.0.0' },
      paths: {
        '/pets': {
          get: {
            responses: {
              '200': {
                description: 'ok',
                content: {
                  'application/json': {
                    schema: { type: 'object', properties: { petName: { type: 'string' } } },
                  },
                },
              },
            },
          },
        },
      },
    });
    const { container } = mount(openapi);
    expect(screen.queryByRole('complementary', { name: 'Schema overview' })).toBeNull();
    expect(container.querySelectorAll('.jte-schema-placeholder').length).toBe(0);
    expect(Array.from(container.querySelectorAll('.jte-schema-name')).map(e => e.textContent)).toContain('petName');
    selectCard(container, 'petName');
    const props = panel();
    expect(props.querySelector('select')).toBeNull();
    expect(props.querySelector('input')).toBeNull();
    expect(props.textContent).toMatch(/string/i);
    expect(screen.queryByLabelText('Specified')).toBeNull();
  });
});

describe('Design View settings', () => {
  const SCHEMA = JSON.stringify({
    $schema: DRAFT7,
    type: 'object',
    properties: {
      value: { type: 'string', enum: ['a', 'b'], description: 'A long descriptive text about the value' },
    },
  });

  it('toggles details and placeholders from the toolbar and applies display settings', () => {
    const onSettingsChange = jest.fn();
    const { container } = mount(SCHEMA, { onSettingsChange });
    const toolbar = screen.getByRole('toolbar', { name: 'Diagram' });
    const detailsButton = within(toolbar).getByRole('button', { name: 'Details' });
    const placeholdersButton = within(toolbar).getByRole('button', { name: 'Placeholders' });
    expect(detailsButton.getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelectorAll('.jte-schema-line').length).toBeGreaterThan(0);
    fireEvent.click(detailsButton);
    expect(detailsButton.getAttribute('aria-pressed')).toBe('false');
    expect(container.querySelectorAll('.jte-schema-line').length).toBe(0);
    expect(container.querySelectorAll('.jte-schema-type').length).toBe(0);
    expect(onSettingsChange).toHaveBeenCalled();
    fireEvent.click(placeholdersButton);
    expect(container.querySelectorAll('.jte-schema-placeholder').length).toBe(0);
    fireEvent.click(placeholdersButton);
    expect(container.querySelectorAll('.jte-schema-placeholder').length).toBeGreaterThan(0);

    fireEvent.click(within(toolbar).getByRole('button', { name: 'Settings' }));
    const dialog = screen.getByRole('dialog', { name: 'JSON Schema display configuration' });
    const widthBefore = Number(cardByName(container, 'value')?.querySelector('rect')?.getAttribute('width'));
    const minSlider = within(dialog).getByLabelText('Minimum block width') as HTMLInputElement;
    const maxSlider = within(dialog).getByLabelText('Maximum block width') as HTMLInputElement;
    expect(minSlider.value).toBe('160');
    expect(maxSlider.value).toBe('300');
    fireEvent.change(maxSlider, { target: { value: '240' } });
    expect(maxSlider.value).toBe('240');
    expect(maxSlider.closest('label')?.textContent).toContain('240px');
    fireEvent.change(maxSlider, { target: { value: '300' } });
    fireEvent.change(minSlider, { target: { value: '220' } });
    expect(within(dialog).getByText('220px')).toBeTruthy();
    const widthAfter = Number(cardByName(container, 'value')?.querySelector('rect')?.getAttribute('width'));
    expect(widthAfter).toBeGreaterThanOrEqual(220);
    expect(widthAfter).toBeGreaterThan(widthBefore);
    fireEvent.change(minSlider, { target: { value: '400' } });
    expect(minSlider.value).toBe('300');
    expect(Number(minSlider.value)).toBeLessThanOrEqual(Number(maxSlider.value));

    fireEvent.change(within(dialog).getByLabelText('Parent/Child distance'), { target: { value: '64' } });
    expect(within(dialog).getByText('64px')).toBeTruthy();
    expect((within(dialog).getByLabelText('Description width limit') as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(within(dialog).getByLabelText('Descriptions, limit width'));
    expect((within(dialog).getByLabelText('Description width limit') as HTMLInputElement).disabled).toBe(false);
    expect(container.querySelectorAll('.jte-schema-description').length).toBeGreaterThan(0);

    fireEvent.change(within(dialog).getByLabelText('Predefined'), { target: { value: 'compact' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Apply' }));
    expect((within(dialog).getByLabelText('Minimum block width') as HTMLInputElement).value).toBe('140');
    expect((within(dialog).getByLabelText('Maximum block width') as HTMLInputElement).value).toBe('220');
    expect(onSettingsChange).toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Close display settings' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('saves and loads a display profile and reports invalid profiles', async () => {
    const onSaveProfile = jest.fn().mockResolvedValue(true);
    const onLoadProfile = jest
      .fn()
      .mockResolvedValueOnce({
        name: 'profile.json',
        text: JSON.stringify({
          version: 1,
          widths: { min: 190, max: 340 },
          distances: { parentChild: 48, childChild: 16 },
          show: { details: false, placeholders: false, descriptions: true },
          descriptionWidth: 200,
        }),
      })
      .mockResolvedValueOnce({ name: 'bad.json', text: '{"version": 99}' });
    mount(SCHEMA, { onSettingsChange: jest.fn(), onSaveProfile, onLoadProfile });
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const dialog = screen.getByRole('dialog', { name: 'JSON Schema display configuration' });
    fireEvent.change(within(dialog).getByLabelText('Minimum block width'), { target: { value: '190' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSaveProfile).toHaveBeenCalled());
    const [text, name] = onSaveProfile.mock.calls[0];
    expect(name).toBe('schema-display.json');
    expect(JSON.parse(text)).toMatchObject({ version: 1, widths: { min: 190, max: 300 } });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Load' }));
    await waitFor(() => {
      expect((within(dialog).getByLabelText('Minimum block width') as HTMLInputElement).value).toBe('190');
      expect((within(dialog).getByLabelText('Maximum block width') as HTMLInputElement).value).toBe('340');
    });
    expect((within(dialog).getByLabelText('Details') as HTMLInputElement).checked).toBe(false);
    expect((within(dialog).getByLabelText('Placeholders') as HTMLInputElement).checked).toBe(false);
    expect((within(dialog).getByLabelText('Descriptions, limit width') as HTMLInputElement).checked).toBe(true);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Load' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/bad\.json/));
    expect((within(dialog).getByLabelText('Minimum block width') as HTMLInputElement).value).toBe('190');
  });
});
