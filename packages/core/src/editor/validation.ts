// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

// Валидация (§7.7): метасхема JSON Schema, обязательная структура OpenAPI,
// данные по внешней схеме. ajv грузится лениво: базовый бандл без него.
import type { Diagnostic, DocNode, DocumentKind } from '../document/index.js';

/** Ошибка валидации, привязанная к пути узла документа. */
export interface ValidationError {
  /** Путь узла от корня: ключи объектов и индексы массивов. */
  path: (string | number)[];
  message: string;
  /** Ключевое слово схемы, которое не выполнено. */
  keyword: string;
}

/** Результат валидации. */
export interface ValidationResult {
  /** Документ соответствует схеме. */
  valid: boolean;
  errors: ValidationError[];
}

const EMPTY: ValidationResult = { valid: true, errors: [] };

/** Кэш скомпилированных валидаторов: схема → функция. */
const compiled = new Map<string, (data: unknown) => ValidationError[]>();

type AjvModule = typeof import('ajv');
type AjvInstance = InstanceType<AjvModule['default']>;

/** Создаёт экземпляр ajv с форматами и метасхемой по draft. */
async function createAjv(draft: '07' | '2019' | '2020'): Promise<AjvInstance> {
  const [{ default: Ajv2020 }, { default: Ajv2019 }, { default: Ajv }, formats] = await Promise.all([
    import('ajv/dist/2020.js'),
    import('ajv/dist/2019.js'),
    import('ajv'),
    import('ajv-formats'),
  ]);
  const Ctor = draft === '2020' ? Ajv2020 : draft === '2019' ? Ajv2019 : Ajv;
  // strict: true — метасхема должна ловить неверные значения ключевых слов (например, type: 42).
  const ajv = new Ctor({ allErrors: true, strict: true, validateFormats: true, allowUnionTypes: true });
  (formats.default ?? formats)(ajv);
  return ajv as unknown as AjvInstance;
}

/** Draft метасхемы по значению `$schema`. */
export function draftOf(schemaUri: unknown): '07' | '2019' | '2020' {
  const uri = typeof schemaUri === 'string' ? schemaUri : '';
  if (uri.includes('2020-12')) return '2020';
  if (uri.includes('2019-09')) return '2019';
  return '07';
}

/** Плоский объект из узла документа: для передачи в ajv. */
export function valueOf(node: DocNode | null | undefined): unknown {
  if (!node) return undefined;
  if (node.kind === 'value') return node.value;
  if (node.kind === 'array') return node.children.map(child => valueOf(child));
  const out: Record<string, unknown> = {};
  for (const child of node.children) {
    if (child.key !== null) out[child.key] = valueOf(child);
  }
  return out;
}

/** Путь из `instancePath` ajv (`/a/b/0`) в массив сегментов. */
export function pathFromInstancePath(instancePath: string): (string | number)[] {
  if (!instancePath) return [];
  return instancePath
    .split('/')
    .slice(1)
    .map(segment => segment.replace(/~1/g, '/').replace(/~0/g, '~'))
    .map(segment => (/^\d+$/.test(segment) ? Number(segment) : segment));
}

/** Ошибки ajv → ошибки с путями. */
interface AjvErrorLike {
  instancePath: string;
  message?: string;
  keyword: string;
  params?: { missingProperty?: string };
}

function toErrors(list: readonly AjvErrorLike[] | null | undefined): ValidationError[] {
  if (!list) return [];
  return list.map(error => {
    const base = pathFromInstancePath(error.instancePath);
    // Ошибка required относится к объекту, в котором нет свойства: путь указывает на отсутствующее свойство.
    const path =
      error.keyword === 'required' && error.params?.missingProperty !== undefined
        ? [...base, error.params.missingProperty]
        : base;
    return { path, message: error.message ?? 'Invalid value', keyword: error.keyword };
  });
}

/** Скомпилированный валидатор по схеме (с кэшем по JSON-тексту схемы). */
async function validatorFor(schema: unknown, draft: '07' | '2019' | '2020'): Promise<(data: unknown) => ValidationError[]> {
  const key = `${draft}:${JSON.stringify(schema)}`;
  const cached = compiled.get(key);
  if (cached) return cached;
  const ajv = await createAjv(draft);
  const validate = ajv.compile(schema as object);
  const fn = (data: unknown): ValidationError[] => (validate(data) ? [] : toErrors(validate.errors));
  compiled.set(key, fn);
  return fn;
}

/** Проверяет документ-схему по её метасхеме. */
export async function validateSchemaDocument(root: DocNode | null): Promise<ValidationResult> {
  if (!root || root.kind !== 'object') return EMPTY;
  const schemaNode = root.children.find(child => child.key === '$schema');
  const draft = draftOf(schemaNode?.value);
  const data = valueOf(root);
  try {
    const ajv = await createAjv(draft);
    // validateSchema проверяет саму схему по метасхеме, а не данные по ней.
    const ok = ajv.validateSchema(data as object);
    const errors = ok ? [] : toErrors(ajv.errors as unknown as AjvErrorLike[] | null);
    return { valid: errors.length === 0, errors };
  } catch (error) {
    return { valid: false, errors: [{ path: [], message: error instanceof Error ? error.message : String(error), keyword: 'schema' }] };
  }
}

/** URI метасхемы по draft. */
function schemaUri(draft: '07' | '2019' | '2020'): string {
  if (draft === '2020') return 'https://json-schema.org/draft/2020-12/schema';
  if (draft === '2019') return 'https://json-schema.org/draft/2019-09/schema';
  return 'http://json-schema.org/draft-07/schema#';
}

/** Обязательная структура OpenAPI (§7.7): корень, info, paths, методы, responses. */
export function validateOpenApiStructure(root: DocNode | null, kind: DocumentKind, version?: string): ValidationResult {
  if (!root || root.kind !== 'object' || kind !== 'openapi') return EMPTY;
  const errors: ValidationError[] = [];
  const get = (node: DocNode, key: string): DocNode | undefined => node.children.find(child => child.key === key);
  const push = (path: (string | number)[], message: string, keyword: string) => errors.push({ path, message, keyword });

  if (!get(root, 'info')) push(['info'], 'OpenAPI requires an "info" object', 'required');
  else if (get(root, 'info')!.kind !== 'object') push(['info'], '"info" must be an object', 'type');

  if (!get(root, 'paths')) push(['paths'], 'OpenAPI requires a "paths" object', 'required');
  else if (get(root, 'paths')!.kind !== 'object') push(['paths'], '"paths" must be an object', 'type');

  const methods = new Set(['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace']);
  const paths = get(root, 'paths');
  if (paths && paths.kind === 'object') {
    for (const pathNode of paths.children) {
      if (pathNode.kind !== 'object' || pathNode.key === null) continue;
      for (const operation of pathNode.children) {
        if (operation.key === null || operation.key.startsWith('x-') || operation.key === 'parameters' || operation.key === '$ref') continue;
        if (!methods.has(operation.key.toLowerCase())) {
          push(['paths', pathNode.key, operation.key], `"${operation.key}" is not an HTTP method`, 'method');
          continue;
        }
        if (operation.kind !== 'object') {
          push(['paths', pathNode.key, operation.key], 'An operation must be an object', 'type');
          continue;
        }
        const responses = get(operation, 'responses');
        if (!responses) push(['paths', pathNode.key, operation.key, 'responses'], 'An operation requires "responses"', 'required');
        else if (responses.kind !== 'object') push(['paths', pathNode.key, operation.key, 'responses'], '"responses" must be an object', 'type');
      }
    }
  }

  // Swagger 2.0: схемы в definitions, ответы в paths.*.responses.*.schema.
  if (version === '2.0' && !get(root, 'swagger')) push([], 'Swagger 2.0 requires "swagger"', 'required');
  return { valid: errors.length === 0, errors };
}

/** Проверяет данные по внешней схеме (строка JSON/YAML или объект). */
export async function validateData(data: unknown, schema: unknown, schemaUriValue?: string): Promise<ValidationResult> {
  if (schema === undefined || schema === null) return EMPTY;
  const draft = draftOf(schemaUriValue ?? (schema as { $schema?: unknown }).$schema);
  try {
    const errors = await (await validatorFor(schema, draft))(data);
    return { valid: errors.length === 0, errors };
  } catch (error) {
    return { valid: false, errors: [{ path: [], message: error instanceof Error ? error.message : String(error), keyword: 'schema' }] };
  }
}

/** Ошибки валидации → диагностики с позициями в тексте документа. */
export function errorsToDiagnostics(
  errors: readonly ValidationError[],
  root: DocNode | null,
  lines?: { position(offset: number): { line: number; column: number } },
): Diagnostic[] {
  if (!root) return [];
  const index = new Map<string, DocNode>();
  const walk = (node: DocNode): void => {
    index.set(JSON.stringify(node.getPath()), node);
    node.children.forEach(walk);
  };
  walk(root);
  return errors.map(error => {
    const node = index.get(JSON.stringify(error.path)) ?? root;
    const offset = node.range.start;
    const position = lines ? lines.position(offset) : { line: 0, column: 0 };
    return {
      severity: 'error' as const,
      message: error.message,
      line: position.line,
      column: position.column,
      offset,
      length: Math.max(1, node.range.nodeEnd - node.range.start),
    };
  });
}
