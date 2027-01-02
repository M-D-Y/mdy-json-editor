// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.


// jsdom не выполняет раскладку; виртуализатору нужны измерения и ResizeObserver.
class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub;

const size = { width: 800, height: 600, top: 0, left: 0, right: 800, bottom: 600, x: 0, y: 0, toJSON: () => ({}) };
HTMLElement.prototype.getBoundingClientRect = function () {
  return size as DOMRect;
};
for (const prop of ['clientHeight', 'offsetHeight', 'scrollHeight'] as const) {
  Object.defineProperty(HTMLElement.prototype, prop, { configurable: true, get: () => 600 });
}
for (const prop of ['clientWidth', 'offsetWidth', 'scrollWidth'] as const) {
  Object.defineProperty(HTMLElement.prototype, prop, { configurable: true, get: () => 800 });
}

// jsdom reports mouse events; keep MouseEvent properties for pointer-event handlers.
if (typeof window.PointerEvent === 'undefined') {
  Object.defineProperty(window, 'PointerEvent', { configurable: true, value: window.MouseEvent });
}

// В этом окружении jsdom localStorage может отсутствовать (Node без --localstorage-file) —
// подменяем его простым хранилищем в памяти, чтобы проверять запоминание настроек.
class MemoryStorage {
  private readonly data = new Map<string, string>();
  get length(): number {
    return this.data.size;
  }
  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, String(value));
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
  clear(): void {
    this.data.clear();
  }
}
try {
  if (!window.localStorage) {
    Object.defineProperty(window, 'localStorage', { configurable: true, value: new MemoryStorage() });
  }
} catch {
  Object.defineProperty(window, 'localStorage', { configurable: true, value: new MemoryStorage() });
}

// Без globals Testing Library не размонтирует деревья между тестами.
import { afterEach } from '@jest/globals';
import { cleanup } from '@testing-library/react';
afterEach(() => {
  cleanup();
  // Ширины колонок и режим плотности запоминаются в localStorage — тесты не должны влиять друг на друга.
  try {
    window.localStorage.clear();
  } catch {
    // Хранилище недоступно — тестам оно и не нужно.
  }
  // Подменённый в тесте буфер обмена не должен переходить в следующий тест.
  try {
    delete (navigator as unknown as { clipboard?: unknown }).clipboard;
  } catch {
    // Буфер обмена не подменялся.
  }
  try {
    delete (window as unknown as { electronAPI?: unknown }).electronAPI;
  } catch {
    // API Electron не подменялось.
  }
});
