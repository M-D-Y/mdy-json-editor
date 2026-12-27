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

// Файловые операции приложения: чтение, запись, определение формата по расширению.
import { readFile, writeFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';

export type DocFormat = 'json' | 'yaml';

/** Формат документа по расширению файла; null — расширение не говорит о формате. */
export function formatFromPath(filePath: string): DocFormat | null {
  const ext = extname(filePath).toLowerCase();
  if (ext === '.json' || ext === '.jsonc') return 'json';
  if (ext === '.yaml' || ext === '.yml') return 'yaml';
  return null;
}

/** Фильтры диалога открытия и сохранения. */
export const FILE_FILTERS = [
  { name: 'JSON / YAML', extensions: ['json', 'jsonc', 'yaml', 'yml'] },
  { name: 'JSON', extensions: ['json', 'jsonc'] },
  { name: 'YAML', extensions: ['yaml', 'yml'] },
  { name: 'All files', extensions: ['*'] },
];

/** Читает файл как UTF-8; возвращает путь, имя и текст. */
export async function readDocument(filePath: string): Promise<{ path: string; name: string; text: string }> {
  const text = await readFile(filePath, 'utf8');
  return { path: filePath, name: basename(filePath), text };
}

/** Записывает текст в файл как UTF-8; возвращает путь и имя. */
export async function writeDocument(filePath: string, text: string): Promise<{ path: string; name: string }> {
  await writeFile(filePath, text, 'utf8');
  return { path: filePath, name: basename(filePath) };
}

/** Расширение по формату документа — для предложения имени при «Сохранить как». */
export function extensionFor(format: DocFormat): string {
  return format === 'yaml' ? '.yaml' : '.json';
}
