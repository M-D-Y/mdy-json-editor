// Copyright 2026 Muratov Dmitry
// SPDX-License-Identifier: Apache-2.0
// Licensed under the Apache License, Version 2.0 (the "License");
// see the LICENSE file for the full text.

// jsdom does not lay out or observe sizes; UI virtualization expects both.
class ResizeObserverStub { observe(): void {} unobserve(): void {} disconnect(): void {} }
(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub;
const size = { width: 800, height: 600, top: 0, left: 0, right: 800, bottom: 600, x: 0, y: 0, toJSON: () => ({}) };
HTMLElement.prototype.getBoundingClientRect = function () { return size as DOMRect; };
for (const prop of ['clientHeight', 'offsetHeight', 'scrollHeight'] as const) Object.defineProperty(HTMLElement.prototype, prop, { configurable: true, get: () => 600 });
for (const prop of ['clientWidth', 'offsetWidth', 'scrollWidth'] as const) Object.defineProperty(HTMLElement.prototype, prop, { configurable: true, get: () => 800 });
class MemoryStorage { private data = new Map<string, string>(); get length() { return this.data.size; } key(i: number) { return [...this.data.keys()][i] ?? null; } getItem(k: string) { return this.data.get(k) ?? null; } setItem(k: string, v: string) { this.data.set(k, String(v)); } removeItem(k: string) { this.data.delete(k); } clear() { this.data.clear(); } }
try { if (!window.localStorage) Object.defineProperty(window, 'localStorage', { configurable: true, value: new MemoryStorage() }); } catch { Object.defineProperty(window, 'localStorage', { configurable: true, value: new MemoryStorage() }); }
import { afterEach } from '@jest/globals';
import { cleanup } from '@testing-library/react';
afterEach(() => { cleanup(); try { window.localStorage.clear(); } catch {} });
