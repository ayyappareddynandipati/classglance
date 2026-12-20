import { test } from '@playwright/test';
import { PAGES, expectNotBlank, record, useDemo } from './helpers';

// Records every link, button, input and tab on each page (used for the report's coverage list).
for (const p of PAGES) {
    test(`inventory: ${p.name}`, async ({ page }) => {
        if (p.role) await useDemo(page, p.role);
        await page.goto(p.path);
        await expectNotBlank(page);
        const items = await page.evaluate(() => {
            const vis = (el: Element) => !!(el as HTMLElement).offsetParent || getComputedStyle(el).position === 'fixed';
            const name = (el: Element) =>
                (el.getAttribute('aria-label') || (el as HTMLElement).innerText || el.getAttribute('placeholder') || '')
                    .trim()
                    .replace(/\s+/g, ' ')
                    .slice(0, 40);
            return {
                links: [...document.querySelectorAll('a[href]')].filter(vis).map((a) => `${name(a)} -> ${a.getAttribute('href')}`),
                buttons: [...document.querySelectorAll('button,[role=button]')].filter(vis).map(name),
                inputs: [...document.querySelectorAll('input,select,textarea')].map(
                    (i) => `${i.getAttribute('type') || i.tagName.toLowerCase()}:${i.getAttribute('name') || i.id}`,
                ),
                tabs: [...document.querySelectorAll('[role=tab]')].map(name),
                h1: [...document.querySelectorAll('h1')].map(name),
            };
        });
        record('inventory', { page: p.name, path: p.path, ...items });
    });
}
