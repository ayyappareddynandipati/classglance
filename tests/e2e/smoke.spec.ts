import { expect, test } from '@playwright/test';
import { expectNotBlank } from './helpers';

test('@core app boots: landing renders and backend answers', async ({ page, request }) => {
    const res = await page.goto('/');
    expect(res?.status()).toBe(200);
    await expectNotBlank(page);
    const api = await request.get('http://127.0.0.1:8010/');
    expect(await api.json()).toEqual({ message: 'ClassGlance API is running' });
});
