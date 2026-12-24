import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

if (typeof globalThis.localStorage === 'undefined') {
    const store = new Map();
    const memoryStorage = {
        getItem: (key) => (store.has(String(key)) ? store.get(String(key)) : null),
        setItem: (key, value) => store.set(String(key), String(value)),
        removeItem: (key) => store.delete(String(key)),
        clear: () => store.clear(),
        key: (index) => Array.from(store.keys())[index] ?? null,
        get length() {
            return store.size;
        },
    };
    Object.defineProperty(globalThis, 'localStorage', { value: memoryStorage, configurable: true, writable: true });
    if (typeof window !== 'undefined') {
        Object.defineProperty(window, 'localStorage', { value: memoryStorage, configurable: true, writable: true });
    }
}

afterEach(() => {
    cleanup();
    localStorage.clear();
    if (typeof sessionStorage !== 'undefined') sessionStorage.clear();
});
