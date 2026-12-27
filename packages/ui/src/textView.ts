// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


/** Общий контракт текстового вида: переход к позиции (сообщение об ошибке, строка таблицы). */
export interface TextViewHandle {
  /** Прокрутить текст к позиции и выделить диапазон. */
  reveal(offset: number, length?: number): void;
}

/** Позиция в тексте документа: смещение и длина диапазона. */
export interface TextLocation {
  offset: number;
  length: number;
}
