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

import type { DocNode, ParsedDoc } from './types.js';
import { LineIndex } from './lineIndex.js';
import { isWhitespace, type TextEdit } from './textEdit.js';

export interface EditContext {
  text: string;
  doc: ParsedDoc;
  lines: LineIndex;
}

const isBlank = (ch: string | undefined): boolean => ch === ' ' || ch === '\t';

/** Допустимый отступ элемента последовательности: пробелы и, возможно, маркер «- ». */
const SEQ_INDENT = /^[ \t]*(- )?$/;

/** YAML-элемент последовательности начинается строкой с маркером «- ». */
const SEQ_MARKER = /^[ \t]*- /;

/** Смещение перевода строки, заканчивающего строку с данным смещением; -1, если его нет. */
function newlineAfter(text: string, offset: number): number {
  return text.indexOf('\n', Math.max(offset, 0));
}

/** Замена значения узла; ключ, якорь и хвостовой комментарий остаются на месте. */
export function replaceValueEdit(ctx: EditContext, node: DocNode, valueText: string): TextEdit {
  const { text } = ctx;
  const start = node.range.valueStart;
  const end = node.parent === null ? node.range.nodeEnd : node.range.valueEnd;
  let insert = valueText;
  // Пустое значение `key:` записывается после двоеточия; пробелы добавляются только при необходимости.
  if (start === end && insert !== '') {
    const prev = start > 0 ? text[start - 1] : '';
    const next = text[end] ?? '';
    if (prev && !isWhitespace(prev)) insert = ' ' + insert;
    if (next && !isWhitespace(next) && next !== ',' && next !== '}' && next !== ']') insert += ' ';
  }
  return { pos: start, removeLen: end - start, insert };
}

/** Замена ключа члена объекта. */
export function replaceKeyEdit(node: DocNode, keyText: string): TextEdit {
  const start = node.range.keyStart ?? node.range.start;
  const end = node.range.keyEnd ?? start;
  return { pos: start, removeLen: end - start, insert: keyText };
}

/** Коллекция, в которой элементы разделены запятыми: любая в JSON, flow-стиль в YAML. */
function hasCommas(ctx: EditContext, node: DocNode | null | undefined): boolean {
  if (ctx.doc.format === 'json') return true;
  return node?.parent?.meta.flow === true;
}

/** Удаление узла вместе с запятыми, хвостовым комментарием и переводом строки. */
export function removeNodeEdit(ctx: EditContext, node: DocNode): TextEdit[] {
  const { text, doc, lines } = ctx;
  const commas = hasCommas(ctx, node);
  const parent = node.parent ?? undefined;
  let start = node.range.keyStart ?? node.range.valueStart;
  let end = node.range.nodeEnd;

  // Единственный член скобочной коллекции удаляется вместе с её содержимым: { \n "a": 1 \n } → {}
  if (parent && parent.children.length === 1) {
    const open = parent.range.valueStart;
    const close = parent.range.valueEnd - 1;
    if (text[open] === '{' || text[open] === '[') {
      return [{ pos: open + 1, removeLen: close - open - 1, insert: '' }];
    }
  }

  const lineStart = lines.lineStart(start);
  const lineHead = text.slice(lineStart, start);
  // Элемент последовательности YAML стоит на отдельной строке, хотя перед ним есть маркер «- ».
  const isSeqItem = doc.format === 'yaml' && node.key === null;
  const ownLine = lineHead.trim() === '' || (isSeqItem && SEQ_MARKER.test(lineHead));

  let e = end;
  while (isBlank(text[e])) e++;
  const commaAfter = commas && text[e] === ',';
  let commaBefore = false;
  if (commaAfter) {
    end = e + 1;
    if (!ownLine && text[end] === ' ') end++;
  } else {
    let p = start;
    while (p > 0 && isBlank(text[p - 1])) p--;
    if (commas && p > 0 && text[p - 1] === ',') {
      start = p - 1;
      commaBefore = true;
    }
  }

  if (ownLine && !commaBefore) {
    start = lineStart;
    // До конца строки за узлом может быть только пробел или комментарий — они уходят вместе с узлом.
    // В YAML конец узла уже включает перевод строки, поэтому поиск ведётся от последнего символа узла.
    const nl = newlineAfter(text, end - 1);
    const tail = nl === -1 || nl >= end ? '' : text.slice(end, nl);
    if (nl !== -1 && (tail.trim() === '' || /^[ \t]*(#|\/\/)/.test(tail))) end = nl + 1;
  }

  const edits: TextEdit[] = [{ pos: start, removeLen: end - start, insert: '' }];
  // В блочном JSON после удаления последнего члена запятая предыдущего становится лишней.
  if (commas && ownLine && !commaAfter && node.index !== null && node.index > 0 && parent) {
    const prev = parent.children[node.index - 1];
    if (prev) {
      let p = prev.range.nodeEnd;
      while (isBlank(text[p])) p++;
      if (text[p] === ',') edits.push({ pos: p, removeLen: 1, insert: '' });
    }
  }
  return edits;
}

/** Отступ от начала строки до первого непробельного символа. */
function indentAt(ctx: EditContext, pos: number): string {
  const { text, lines } = ctx;
  const ls = lines.lineStart(pos);
  let i = ls;
  while (isBlank(text[i])) i++;
  return text.slice(ls, i);
}

/** Отступ строки ребёнка и маркер элемента, который нужно добавить перед текстом ребёнка. */
function indentForChild(ctx: EditContext, parent: DocNode): { indent: string; seqPrefix: string } {
  const { text, doc, lines } = ctx;
  const isJson = doc.format === 'json';
  const kids = parent.children;
  if (kids.length === 0) return { indent: '', seqPrefix: '' };
  const first = kids[0];
  let indent = text.slice(lines.lineStart(first.range.start), first.range.start);
  if (!SEQ_INDENT.test(indent)) indent = indentAt(ctx, first.range.start);
  // В блочном YAML маркер элемента либо входит в отступ первого элемента, либо добавляется явно.
  const seqPrefix = parent.kind === 'array' && !isJson && parent.meta.flow !== true && !indent.endsWith('- ') ? '- ' : '';
  return { indent, seqPrefix };
}

/** Начало перевода строки, на которой заканчивается содержимое до смещения. */
function lineBreakBefore(text: string, offset: number): number {
  const nl = newlineAfter(text, offset - 1);
  if (nl === -1) return text.length;
  return nl > 0 && text[nl - 1] === '\r' ? nl - 1 : nl;
}

/** Хвостовой комментарий строки: ` // note` или ` # note`; иначе пусто. */
const LINE_TAIL = /[ \t]*(?:\/\/|#)[^\n]*$/;

/**
 * Меняет местами двух соседей: верхний узел вырезается и ставится сразу после нижнего.
 * Работает для узлов, записанных построчно; для иных случаев возвращает null.
 */
export function swapNodesEdit(ctx: EditContext, top: DocNode, bottom: DocNode): TextEdit[] | null {
  const { text, lines, doc } = ctx;
  const parent = top.parent;
  if (!parent || top.parent !== bottom.parent) return null;
  const isJson = doc.format === 'json';
  const removal = removeNodeEdit(ctx, top);
  if (removal.length !== 1) return null;
  const main = removal[0];
  const start = top.range.keyStart ?? top.range.valueStart;
  const head = text.slice(lines.lineStart(start), start);
  const ownLine = head.trim() === '' || (doc.format === 'yaml' && top.key === null && SEQ_MARKER.test(head));
  if (!ownLine) return null;

  // Строки-комментарии над узлом описывают его и переезжают вместе с ним.
  const commentMark = isJson ? '//' : '#';
  const { indent, seqPrefix } = indentForChild(ctx, parent);
  {
    const isComment = (ln: number): boolean => {
      const from = lines.lineOffset(ln);
      return text.startsWith(indent + commentMark, from) || text.startsWith(indent + ' ' + commentMark, from);
    };
    for (let ln = lines.lineAt(start) - 1; ln >= 0 && isComment(ln); ln--) {
      main.removeLen += main.pos - lines.lineOffset(ln);
      main.pos = lines.lineOffset(ln);
    }
  }

  // Строка вырезаемого узла без отступа и без запятой; хвостовой комментарий сохраняется отдельно.
  const lead = indent + seqPrefix;
  const raw = text.slice(main.pos, main.pos + main.removeLen).replace(/\r\n/g, '\n').replace(/\n$/, '');
  const firstNl = raw.indexOf('\n');
  const cut = firstNl === -1 ? raw.length : firstNl;
  const first = raw.slice(0, cut);
  if (!first.startsWith(lead)) return null;
  let line = first.slice(lead.length) + raw.slice(cut);
  let tail = '';
  if (isJson) {
    // Запятая и хвостовой комментарий стоят в конце последней строки узла.
    const k = line.lastIndexOf('\n') + 1;
    let last = line.slice(k);
    const match = /^(.*?),([ \t]*(?:\/\/|#).*)$/.exec(last);
    if (match) {
      last = match[1];
      tail = match[2];
    } else {
      const trimmed = last.replace(/\s+$/, '');
      if (trimmed.endsWith(',')) last = trimmed;
      last = last.replace(/,$/, '');
    }
    line = line.slice(0, k) + last;
  }

  // Узел, перед которым встанет вырезанная строка: первый после нижнего, не считая вырезаемого.
  const afterBottom = parent.children.slice((bottom.index ?? 0) + 1).filter(c => c !== top);
  const next = afterBottom[0];
  const eol = doc.eol;
  const insertAt = next ? lines.lineStart(next.range.start) : lineBreakBefore(text, bottom.range.nodeEnd);
  const textToInsert = next
    ? indent + seqPrefix + line + (isJson ? ',' : '') + tail + eol
    : eol + indent + seqPrefix + line + tail;
  const edits: TextEdit[] = [main];

  // JSON: нижний узел становится не последним — после него нужна запятая.
  // Она ставится перед хвостовым комментарием узла, если тот есть.
  let comma: TextEdit | undefined;
  if (isJson && next === undefined) {
    let p = bottom.range.valueEnd;
    while (isBlank(text[p])) p++;
    let q = p;
    while (q > bottom.range.valueStart && isBlank(text[q - 1])) q--;
    // Запятая после комментария переезжает перед ним.
    if (text[p] === ',' && p > q) {
      edits.push({ pos: p, removeLen: 1, insert: '' });
      comma = { pos: q, removeLen: 0, insert: ',' };
    } else if (text[p] !== ',') comma = { pos: q, removeLen: 0, insert: ',' };
  }

  // Правки с равной позицией применяются в порядке следования: запятая — раньше строки.
  if (comma) edits.push(comma);
  edits.push({ pos: insertAt, removeLen: 0, insert: textToInsert });
  return edits;
}

/**
 * Вставка строки ребёнка в родителя-контейнер или в пустое значение `key:`.
 * Возвращает правки либо пустой массив, если место вставки не определено.
 */
export function insertChildEdits(
  ctx: EditContext,
  parent: DocNode,
  childLine: string,
  before?: DocNode,
): TextEdit[] {
  const { text, doc, lines } = ctx;
  const isJson = doc.format === 'json';
  const eol = doc.eol;
  const unit = doc.indentUnit;
  // Во flow-стиле YAML запятые есть, маркер «- » не нужен.
  const parentIsFlow = isJson || parent.meta.flow === true;

  // Пустое значение `key:` становится контейнером с одним ребёнком.
  if (parent.kind === 'value') {
    return [{ pos: parent.range.valueEnd, removeLen: 0, insert: eol + indentAt(ctx, parent.range.start) + unit + childLine }];
  }

  const kids = parent.children;
  if (kids.length > 0) {
    const { indent: childIndent, seqPrefix } = indentForChild(ctx, parent);

    if (before) {
      const start = before.range.start;
      const lineHead = text.slice(lines.lineStart(start), start);
      // Маркер элемента последовательности не считается содержимым: такой элемент стоит на отдельной строке.
      const sharesLine = lineHead.trim() !== '' && !SEQ_MARKER.test(lineHead);
      if (sharesLine) {
        return [{ pos: start, removeLen: 0, insert: childLine + ', ' }];
      }
      const pos = lines.lineStart(start);
      return [{ pos, removeLen: 0, insert: childIndent + seqPrefix + childLine + (isJson ? ',' : '') + eol }];
    }

    const last = kids[kids.length - 1];
    const lastEnd = last.range.nodeEnd;
    const close = parent.range.valueEnd - 1;

    if (parentIsFlow) {
      // Последний ребёнок на той же строке, что и закрывающая скобка.
      const lastOnClosingLine = !text.slice(last.range.valueEnd, close).includes('\n');
      if (lastOnClosingLine) {
        // Последний ребёнок на той же строке, что и закрывающая скобка.
        // Конец узла может захватывать пробелы перед скобкой, поэтому отступ отсчитывается от конца значения.
        const lastValueEnd = last.range.valueEnd;
        let pos = close;
        while (pos > lastValueEnd && isBlank(text[pos - 1])) pos--;
        // Пробелы перед скобкой переставляются за новую запись.
        const pad = text.slice(pos, close);
        return [{ pos, removeLen: pad.length, insert: ', ' + childLine + pad }];
      }
    }

    const edits: TextEdit[] = [];
    if (isJson) {
      let e = lastEnd;
      while (isBlank(text[e])) e++;
      if (text[e] !== ',') edits.push({ pos: lastEnd, removeLen: 0, insert: ',' });
    }
    // Новая строка ставится перед переводом строки последнего ребёнка.
    edits.push({ pos: lineBreakBefore(text, lastEnd), removeLen: 0, insert: eol + childIndent + seqPrefix + childLine });
    return edits;
  }

  // Пустая коллекция {} или [].
  const open = parent.range.valueStart;
  const close = parent.range.valueEnd - 1;
  if (text[open] !== '{' && text[open] !== '[') return [];
  const inner = text.slice(open + 1, close);
  const parentIndent = indentAt(ctx, open);
  const childIndent = parentIndent + unit;
  if (inner.includes('\n')) {
    return [{ pos: close, removeLen: 0, insert: childIndent + childLine + eol + parentIndent }];
  }
  return [{ pos: open + 1, removeLen: inner.length, insert: eol + childIndent + childLine + eol + parentIndent }];
}
