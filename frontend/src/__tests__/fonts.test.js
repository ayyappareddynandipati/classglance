import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FONT_WAIT_MS, prepareFonts } from '../utils/fonts';

const ready = () => document.documentElement.classList.contains('fonts-ready');

describe('prepareFonts', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => {
        vi.useRealTimers();
        delete document.fonts;
        document.documentElement.classList.remove('fonts-ready');
    });
    const useFonts = (load) => Object.defineProperty(document, 'fonts', { value: { load }, configurable: true });

    it('uses Inter when it loads in time', async () => {
        useFonts(() => Promise.resolve([{}]));
        await prepareFonts();
        expect(ready()).toBe(true);
    });

    it('goes on with the fallback font when the files fail', async () => {
        useFonts(() => Promise.reject(new Error('network')));
        await prepareFonts();
        expect(ready()).toBe(false);
    });

    it('stops waiting after the limit and never switches fonts later', async () => {
        const finish = [];
        useFonts(() => new Promise((resolve) => finish.push(resolve)));
        const done = prepareFonts();
        await vi.advanceTimersByTimeAsync(FONT_WAIT_MS);
        await done;
        finish.forEach((resolve) => resolve([{}]));
        await vi.advanceTimersByTimeAsync(10);
        expect(ready()).toBe(false);
    });
});
