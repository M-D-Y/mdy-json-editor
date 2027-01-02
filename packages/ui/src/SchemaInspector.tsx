// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// ─── Инспектор свойств Design View ───────────────────────────────────────────
// Правая панель: фасеты (enum/examples/const/композиции), Details и Constraints.
// Все правки идут через операции @mdy-json-editor/core (общая история Undo/Redo).

import { useId, useState, type ReactNode } from 'react';
import {
  SCHEMA_TYPE_OPTIONS,
  addSchemaBranch,
  parseDefaultInput,
  parseEnumItems,
  readSchemaKeywords,
  removeSchemaBranch,
  removeSchemaDefinition,
  removeSchemaProperty,
  renameSchemaKey,
  scalarToken,
  setSchemaAdditional,
  setSchemaKeyword,
  setSchemaType,
  type DocNode,
  type EditorModel,
  type EditResult,
  type SchemaAdditionalMode,
  type SchemaGraphNode,
  type SchemaTypeChoice,
} from '@mdy-json-editor/core';
import { useT } from './i18n.js';

export interface SchemaInspectorProps {
  editor: EditorModel;
  docId: string;
  graphNode?: SchemaGraphNode | null;
  editable: boolean;
  onError?: (message: string) => void;
  onShowText?: (path: (string | number)[]) => void;
  /** Узел переименован: новый docId для сохранения выделения. */
  onRenamed?: (newId: string) => void;
  onDeleted?: () => void;
  /** Снят флажок Specified: элемент нужно убрать из документа и сохранить в сессии. */
  onHide?: () => void;
}

type Commit<T = string> = (value: T) => void;

const FORMATS = [
  'date-time',
  'date',
  'time',
  'duration',
  'email',
  'idn-email',
  'hostname',
  'ipv4',
  'ipv6',
  'uri',
  'uri-reference',
  'uuid',
  'regex',
  'json-pointer',
];

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="jte-schema-field">
      <span className="jte-schema-field-label">{label}</span>
      {children}
    </label>
  );
}

/** Текстовое/числовое поле с фиксацией по blur/Enter; Esc отменяет ввод. */
function InputField({
  label,
  value,
  onCommit,
  disabled,
  placeholder,
  type = 'text',
  list,
  title,
  min,
  step,
}: {
  label: string;
  value: string;
  onCommit: Commit;
  disabled?: boolean;
  placeholder?: string;
  type?: 'text' | 'number';
  list?: string;
  title?: string;
  min?: number;
  step?: number | 'any';
}) {
  return (
    <Field label={label}>
      <input
        className="jte-schema-input"
        type={type}
        defaultValue={value}
        placeholder={placeholder}
        list={list}
        title={title}
        min={min}
        step={step}
        disabled={disabled}
        onBlur={event => {
          if (event.currentTarget.value !== value) onCommit(event.currentTarget.value);
        }}
        onKeyDown={event => {
          if (event.key === 'Enter') {
            event.preventDefault();
            event.currentTarget.blur();
          }
          if (event.key === 'Escape') {
            event.currentTarget.value = value;
            event.currentTarget.blur();
          }
        }}
      />
    </Field>
  );
}

function TextAreaField({
  label,
  value,
  onCommit,
  disabled,
  placeholder,
}: {
  label: string;
  value: string;
  onCommit: Commit;
  disabled?: boolean;
  placeholder?: string;
}) {
  return (
    <Field label={label}>
      <textarea
        className="jte-schema-textarea"
        rows={2}
        defaultValue={value}
        placeholder={placeholder}
        disabled={disabled}
        onBlur={event => {
          if (event.currentTarget.value !== value) onCommit(event.currentTarget.value);
        }}
        onKeyDown={event => {
          if (event.key === 'Escape') {
            event.currentTarget.value = value;
            event.currentTarget.blur();
          }
        }}
      />
    </Field>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
  disabled,
  title,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
  disabled?: boolean;
  title?: string;
}) {
  return (
    <Field label={label}>
      <select
        className="jte-schema-select"
        value={value}
        onChange={event => onChange(event.target.value)}
        disabled={disabled}
        title={title}
      >
        {options.map(option => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

function CheckField({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="jte-schema-check">
      <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} disabled={disabled} />
      <span>{label}</span>
    </label>
  );
}

function parseJsonInput(text: string): { ok: true; value: unknown } | { ok: false; code: 'invalid-json' } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, code: 'invalid-json' };
  }
}

/** Инспектор выбранного узла схемы. */
export function SchemaInspector({
  editor,
  docId,
  graphNode,
  editable,
  onError,
  onShowText,
  onRenamed,
  onDeleted,
  onHide,
}: SchemaInspectorProps): ReactNode {
  const { t, e } = useT();
  const formatListId = useId();
  const refListId = useId();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const node: DocNode | undefined = editor.getNode(docId);
  if (!node) return null;
  const info = readSchemaKeywords(node);
  const root = editor.getRows()[0] ?? null;
  const version = editor.version;
  const canRename =
    node.key !== null &&
    (node.parent?.key === 'properties' ||
      (node.parent?.key !== null && node.parent?.key !== undefined && ['definitions', '$defs', 'resourceDefinitions'].includes(node.parent.key)));
  const isProperty = Boolean(graphNode?.isProperty);
  const isDefinition = ['definitions', '$defs', 'resourceDefinitions'].includes(node.parent?.key ?? '');
  const canSpecify = isProperty || isDefinition;
  const canDelete = isProperty || isDefinition;
  const hasNestedData = node.children.some(child => child.kind === 'object' || child.kind === 'array');
  const report = (result: EditResult<unknown>): boolean => {
    if (result.ok) return true;
    onError?.((result.code));
    return false;
  };

  const performDelete = (): void => {
    const result = isDefinition ? removeSchemaDefinition(editor, docId) : removeSchemaProperty(editor, docId);
    if (report(result)) onDeleted?.();
  };

  const commitKeyword = (keyword: string, value: unknown): boolean =>
    report(setSchemaKeyword(editor, docId, keyword, value));

  const commitNumber = (keyword: string, text: string, integer: boolean): boolean => {
    const trimmed = text.trim();
    if (trimmed === '') return commitKeyword(keyword, undefined);
    const parsed = Number(trimmed);
    if (trimmed === '' || !Number.isFinite(parsed)) return report({ ok: false, code: 'keyword-not-number', params: { key: keyword } });
    if (integer && (!Number.isInteger(parsed) || parsed < 0)) {
      return report({ ok: false, code: 'keyword-not-integer', params: { key: keyword } });
    }
    return commitKeyword(keyword, parsed);
  };

  // Локальные определения для подсказок $ref.
  const localRefs: string[] = [];
  if (root) {
    for (const mapKey of ['definitions', '$defs', 'resourceDefinitions']) {
      const map = root.children.find(child => child.key === mapKey);
      if (map && map.kind === 'object') {
        for (const entry of map.children) if (entry.key !== null) localRefs.push(`#/${mapKey}/${entry.key}`);
      }
    }
  }

  const declared = info.declaredType;
  const facetKeys: ('enum' | 'examples' | 'const')[] = [];
  if (info.hasEnum) facetKeys.push('enum');
  if (info.hasExamples) facetKeys.push('examples');
  if (info.hasConst) facetKeys.push('const');
  const hasCompositions = info.compositions.allOf + info.compositions.anyOf + info.compositions.oneOf > 0;

  const addFacet = (facet: string): void => {
    if (facet === 'enum') commitKeyword('enum', ['value']);
    else if (facet === 'examples') commitKeyword('examples', ['example']);
    else if (facet === 'const') {
      const value =
        declared === 'number' || declared === 'integer'
          ? 0
          : declared === 'boolean'
            ? false
            : declared === 'null'
              ? null
              : declared === 'object'
                ? {}
                : declared === 'array'
                  ? []
                  : 'value';
      commitKeyword('const', value);
    } else if (facet === 'allOf' || facet === 'anyOf' || facet === 'oneOf') {
      report(addSchemaBranch(editor, docId, facet));
    }
  };

  const missingFacets = [
    { value: 'enum', label: 'Enum' },
    { value: 'examples', label: 'Examples' },
    { value: 'const', label: 'Const' },
    { value: 'allOf', label: 'allOf' },
    { value: 'anyOf', label: 'anyOf' },
    { value: 'oneOf', label: 'oneOf' },
  ].filter(option => {
    if (option.value === 'enum') return !info.hasEnum;
    if (option.value === 'examples') return !info.hasExamples;
    if (option.value === 'const') return !info.hasConst;
    if (option.value === 'allOf') return info.compositions.allOf === 0;
    if (option.value === 'anyOf') return info.compositions.anyOf === 0;
    return info.compositions.oneOf === 0;
  });

  const headerName = node.key ?? graphNode?.name ?? t('schema.inspector.root');

  return (
    <aside className="jte-schema-props jte-schema-inspector" aria-label={t('schema.nodeProperties')}>
      <div className="jte-schema-inspector-head">
        <h3>{headerName}</h3>
        <div className="jte-schema-inspector-actions">
          <button type="button" className="jte-tool" onClick={() => onShowText?.(node.getPath())}>
            {t('schema.node.showInText')}
          </button>
          {editable && canDelete && !confirmDelete && (
            <button
              type="button"
              className="jte-tool"
              onClick={() => {
                if (hasNestedData) setConfirmDelete(true);
                else performDelete();
              }}
            >
              {t('common.delete')}
            </button>
          )}
          {editable && canDelete && confirmDelete && (
            <>
              <button type="button" className="jte-tool jte-schema-danger" onClick={performDelete}>
                {t('schema.inspector.deleteConfirm')}
              </button>
              <button type="button" className="jte-tool" onClick={() => setConfirmDelete(false)}>
                {t('common.cancel')}
              </button>
            </>
          )}
        </div>
      </div>

      {/* ── Контекстные фасеты ─────────────────────────────────────────────── */}
      <section className="jte-schema-section" aria-label={t('schema.inspector.additional')}>
        <div className="jte-schema-section-head">
          <h4>{t('schema.inspector.additional')}</h4>
          {editable && missingFacets.length > 0 && (
            <select
              className="jte-schema-select jte-schema-add-facet"
              aria-label={t('schema.inspector.addParameter')}
              value=""
              onChange={event => {
                if (event.target.value) addFacet(event.target.value);
              }}
            >
              <option value="">{t('schema.inspector.add')}</option>
              {missingFacets.map(option => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="jte-schema-facets" role="group" aria-label={t('schema.inspector.facetValues')}>
          {info.hasEnum && (
            <div className="jte-schema-facet-row" key={`${version}:enum`}>
              <InputField
                label={t('schema.inspector.facet.enum')}
                value={info.enumItems.map(scalarToken).join(', ')}
                placeholder={t('schema.inspector.enumPlaceholder')}
                disabled={!editable}
                onCommit={text => {
                  const items = parseEnumItems(text);
                  commitKeyword('enum', items.length > 0 ? items : undefined);
                }}
              />
            </div>
          )}
          {info.hasExamples && (
            <div className="jte-schema-facet-row" key={`${version}:examples`}>
              <InputField
                label={t('schema.inspector.facet.examples')}
                value={info.examplesText ?? ''}
                placeholder='["example"]'
                title={t('schema.inspector.examplesTitle')}
                disabled={!editable}
                onCommit={text => {
                  if (text.trim() === '') return commitKeyword('examples', undefined);
                  const parsed = parseJsonInput(text);
                  if (!parsed.ok) return report({ ok: false, code: ((parsed as { code?: string }).code ?? 'invalid-json') as 'invalid-json' | 'not-number' | 'expected-integer' });
                  if (!Array.isArray(parsed.value)) return report({ ok: false, code: 'keyword-bad-enum' });
                  return commitKeyword('examples', parsed.value);
                }}
              />
            </div>
          )}
          {info.hasConst && (
            <div className="jte-schema-facet-row" key={`${version}:const`}>
              <InputField
                label={t('schema.inspector.facet.const')}
                value={info.constText ?? ''}
                placeholder={t('schema.inspector.valuePlaceholder')}
                title={t('schema.inspector.constTitle')}
                disabled={!editable}
                onCommit={text => {
                  if (text.trim() === '') return commitKeyword('const', undefined);
                  const parsed = parseJsonInput(text);
                  if (!parsed.ok) return report({ ok: false, code: ((parsed as { code?: string }).code ?? 'invalid-json') as 'invalid-json' | 'not-number' | 'expected-integer' });
                  return commitKeyword('const', parsed.value);
                }}
              />
            </div>
          )}
          {(['allOf', 'anyOf', 'oneOf'] as const).map(keyword =>
            info.compositions[keyword] > 0 ? (
              <div className="jte-schema-facet-row jte-schema-composition-row" key={`${version}:${keyword}`}>
                <span className="jte-schema-field-label">{keyword}</span>
                <span className="jte-schema-composition-count">{info.compositions[keyword]}</span>
                <span className="jte-schema-composition-actions">
                  <button
                    type="button"
                    className="jte-tool"
                    aria-label={t('schema.inspector.addBranch', { keyword })}
                    disabled={!editable}
                    onClick={() => report(addSchemaBranch(editor, docId, keyword))}
                  >
                    +
                  </button>
                  <button
                    type="button"
                    className="jte-tool"
                    aria-label={t('schema.inspector.removeBranch', { keyword })}
                    disabled={!editable}
                    onClick={() => report(removeSchemaBranch(editor, docId, keyword, info.compositions[keyword] - 1))}
                  >
                    −
                  </button>
                </span>
              </div>
            ) : null,
          )}
          {facetKeys.length === 0 && !hasCompositions && <span className="jte-schema-facets-empty" />}
        </div>
      </section>

      {/* ── Details ────────────────────────────────────────────────────────── */}
      <section className="jte-schema-section" aria-label={t('schema.inspector.details')}>
        <h4>{t('schema.inspector.details')}</h4>
        <div className="jte-schema-fields">
          <InputField
            key={`${version}:name`}
            label={t('schema.inspector.name')}
            value={node.key ?? ''}
            disabled={!editable || !canRename}
            onCommit={text => {
              const trimmed = text.trim();
              if (trimmed === '' || trimmed === node.key) return;
              const renamed = renameSchemaKey(editor, docId, trimmed);
              if (renamed.ok) onRenamed?.(renamed.value.id);
              else report(renamed);
            }}
          />
          <SelectField
            label={t('schema.inspector.occurrence')}
            value={graphNode?.required ? 'required' : 'optional'}
            disabled={!editable || !isProperty}
            options={[
              { value: 'optional', label: t('schema.inspector.optional') },
              { value: 'required', label: t('schema.inspector.required') },
            ]}
            onChange={value => report(editor.setRequired(docId, value === 'required'))}
          />
          {canSpecify && (
            <CheckField
              label={t('schema.inspector.specified')}
              checked
              disabled={!editable}
              onChange={checked => {
                if (!checked) onHide?.();
              }}
            />
          )}
          <InputField
            key={`${version}:ref`}
            label={t('schema.inspector.reference')}
            value={info.ref ?? ''}
            placeholder="#/$defs/Name"
            list={refListId}
            disabled={!editable}
            onCommit={text => commitKeyword('$ref', text.trim() === '' ? undefined : text.trim())}
          />
          <InputField
            key={`${version}:id`}
            label={t('schema.inspector.id')}
            value={info.id ?? ''}
            disabled={!editable}
            onCommit={text => commitKeyword(info.idKey ?? '$id', text.trim() === '' ? undefined : text.trim())}
          />
          <InputField
            key={`${version}:title`}
            label={t('schema.inspector.title')}
            value={info.title ?? ''}
            disabled={!editable}
            onCommit={text => commitKeyword('title', text.trim() === '' ? undefined : text)}
          />
          <TextAreaField
            key={`${version}:description`}
            label={t('schema.inspector.description')}
            value={info.description ?? ''}
            disabled={!editable}
            onCommit={text => commitKeyword('description', text.trim() === '' ? undefined : text)}
          />
          <SelectField
            label={t('schema.inspector.type')}
            value={declared ?? 'any'}
            disabled={!editable}
            options={SCHEMA_TYPE_OPTIONS}
            onChange={value => report(setSchemaType(editor, docId, value as SchemaTypeChoice))}
          />
          <InputField
            key={`${version}:default`}
            label={t('schema.inspector.default')}
            value={info.hasDefault ? (info.defaultValue === null ? 'null' : String(info.defaultValue)) : ''}
            disabled={!editable || info.defaultType === null}
            title={info.defaultType === null ? t('schema.inspector.defaultHint') : undefined}
            onCommit={text => {
              if (text.trim() === '') return commitKeyword('default', undefined);
              if (!info.defaultType) return;
              const parsed = parseDefaultInput(text, info.defaultType);
              if (!parsed.ok) return report({ ok: false, code: ((parsed as { code?: string }).code ?? 'invalid-json') as 'invalid-json' | 'not-number' | 'expected-integer' });
              return commitKeyword('default', parsed.value);
            }}
          />
        </div>
        <datalist id={refListId}>
          {localRefs.map(ref => (
            <option key={ref} value={ref} />
          ))}
        </datalist>
      </section>

      {/* ── Constraints ────────────────────────────────────────────────────── */}
      <section className="jte-schema-section" aria-label={t('schema.inspector.constraints')}>
        <h4>{t('schema.inspector.constraints')}</h4>
        <div className="jte-schema-fields">
          {declared === 'string' && (
            <>
              <InputField
                key={`${version}:minLength`}
                label={t('schema.inspector.minLength')}
                type="number"
                min={0}
                step={1}
                value={info.minLength !== null ? String(info.minLength) : ''}
                disabled={!editable}
                onCommit={text => commitNumber('minLength', text, true)}
              />
              <InputField
                key={`${version}:maxLength`}
                label={t('schema.inspector.maxLength')}
                type="number"
                min={0}
                step={1}
                value={info.maxLength !== null ? String(info.maxLength) : ''}
                disabled={!editable}
                onCommit={text => commitNumber('maxLength', text, true)}
              />
              <InputField
                key={`${version}:pattern`}
                label={t('schema.inspector.pattern')}
                value={info.pattern ?? ''}
                disabled={!editable}
                onCommit={text => commitKeyword('pattern', text.trim() === '' ? undefined : text)}
              />
              <InputField
                key={`${version}:format`}
                label={t('schema.inspector.format')}
                value={info.format ?? ''}
                list={formatListId}
                disabled={!editable}
                onCommit={text => commitKeyword('format', text.trim() === '' ? undefined : text.trim())}
              />
              <datalist id={formatListId}>
                {FORMATS.map(format => (
                  <option key={format} value={format} />
                ))}
              </datalist>
            </>
          )}
          {(declared === 'number' || declared === 'integer') && (
            <>
              <InputField
                key={`${version}:minimum`}
                label={t('schema.inspector.minimum')}
                type="number"
                step="any"
                value={info.minimum !== null ? String(info.minimum) : ''}
                disabled={!editable}
                onCommit={text => commitNumber('minimum', text, false)}
              />
              <InputField
                key={`${version}:exclusiveMinimum`}
                label={t('schema.inspector.exclusiveMinimum')}
                type="number"
                step="any"
                value={info.exclusiveMinimum !== null ? String(info.exclusiveMinimum) : ''}
                disabled={!editable}
                onCommit={text => commitNumber('exclusiveMinimum', text, false)}
              />
              <InputField
                key={`${version}:maximum`}
                label={t('schema.inspector.maximum')}
                type="number"
                step="any"
                value={info.maximum !== null ? String(info.maximum) : ''}
                disabled={!editable}
                onCommit={text => commitNumber('maximum', text, false)}
              />
              <InputField
                key={`${version}:exclusiveMaximum`}
                label={t('schema.inspector.exclusiveMaximum')}
                type="number"
                step="any"
                value={info.exclusiveMaximum !== null ? String(info.exclusiveMaximum) : ''}
                disabled={!editable}
                onCommit={text => commitNumber('exclusiveMaximum', text, false)}
              />
              <InputField
                key={`${version}:multipleOf`}
                label={t('schema.inspector.multipleOf')}
                type="number"
                step="any"
                value={info.multipleOf !== null ? String(info.multipleOf) : ''}
                disabled={!editable}
                onCommit={text => commitNumber('multipleOf', text, false)}
              />
            </>
          )}
          {declared === 'array' && (
            <>
              <InputField
                key={`${version}:minItems`}
                label={t('schema.inspector.minItems')}
                type="number"
                min={0}
                step={1}
                value={info.minItems !== null ? String(info.minItems) : ''}
                disabled={!editable}
                onCommit={text => commitNumber('minItems', text, true)}
              />
              <InputField
                key={`${version}:maxItems`}
                label={t('schema.inspector.maxItems')}
                type="number"
                min={0}
                step={1}
                value={info.maxItems !== null ? String(info.maxItems) : ''}
                disabled={!editable}
                onCommit={text => commitNumber('maxItems', text, true)}
              />
              <CheckField
                label={t('schema.inspector.uniqueItems')}
                checked={info.uniqueItems}
                disabled={!editable}
                onChange={checked => commitKeyword('uniqueItems', checked)}
              />
              <SelectField
                label={t('schema.inspector.additionalItems')}
                value={info.additionalItems}
                disabled={!editable}
                options={[
                  { value: 'allowed', label: t('schema.inspector.allowed') },
                  { value: 'forbidden', label: t('schema.inspector.forbidden') },
                  { value: 'schema', label: t('schema.inspector.schemaOption') },
                ]}
                onChange={value => report(setSchemaAdditional(editor, docId, 'additionalItems', value as SchemaAdditionalMode))}
              />
            </>
          )}
          {declared === 'object' && (
            <>
              <InputField
                key={`${version}:minProperties`}
                label={t('schema.inspector.minProperties')}
                type="number"
                min={0}
                step={1}
                value={info.minProperties !== null ? String(info.minProperties) : ''}
                disabled={!editable}
                onCommit={text => commitNumber('minProperties', text, true)}
              />
              <InputField
                key={`${version}:maxProperties`}
                label={t('schema.inspector.maxProperties')}
                type="number"
                min={0}
                step={1}
                value={info.maxProperties !== null ? String(info.maxProperties) : ''}
                disabled={!editable}
                onCommit={text => commitNumber('maxProperties', text, true)}
              />
              <SelectField
                label={t('schema.inspector.additionalProperties')}
                value={info.additionalProperties}
                disabled={!editable}
                options={[
                  { value: 'allowed', label: t('schema.inspector.allowed') },
                  { value: 'forbidden', label: t('schema.inspector.forbidden') },
                  { value: 'schema', label: t('schema.inspector.schemaOption') },
                ]}
                onChange={value => report(setSchemaAdditional(editor, docId, 'additionalProperties', value as SchemaAdditionalMode))}
              />
            </>
          )}
        </div>
      </section>
    </aside>
  );
}
