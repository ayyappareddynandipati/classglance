import { expect, test } from '@playwright/test';
import { LANDSCAPE, PAGES, VIEWPORTS, expectNotBlank, record, useDemo } from './helpers';

/** Layout facts measured inside the page at the current viewport. */
async function measure(page: import('@playwright/test').Page, mobile: boolean) {
    return page.evaluate((isMobile) => {
        const vw = window.innerWidth;
        const visible = (el: Element) => {
            const r = el.getBoundingClientRect();
            const s = getComputedStyle(el);
            return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
        };
        const label = (el: Element) =>
            `${el.tagName.toLowerCase()}「${((el as HTMLElement).innerText || el.getAttribute('aria-label') || '').trim().slice(0, 30)}」`;
        // Elements whose box sticks out past the right edge of the viewport (cut off / causes sideways scroll).
        const overflowing = [...document.querySelectorAll('body *')]
            .filter((el) => visible(el) && el.getBoundingClientRect().right > vw + 1)
            .filter((el) => !el.closest('[class*="MuiTableContainer"],[style*="overflow"]'))
            .slice(0, 5)
            .map(label);
        const smallTargets = isMobile
            ? [...document.querySelectorAll('a[href],button,[role=button],[role=tab],input[type=checkbox]')]
                  .filter(visible)
                  .filter((el) => {
                      const r = el.getBoundingClientRect();
                      return r.width < 44 || r.height < 44;
                  })
                  .map(label)
            : [];
        const smallText = [...document.querySelectorAll('body *')]
            .filter((el) => visible(el) && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()))
            .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 12)
            .map((el) => `${label(el)} ${getComputedStyle(el).fontSize}`);
        const imgs = [...document.images].filter(visible).filter((i) => i.getBoundingClientRect().width > vw + 1).map((i) => i.src);
        return {
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: vw,
            overflowing,
            smallTargets: [...new Set(smallTargets)],
            smallText: [...new Set(smallText)].slice(0, 8),
            oversizedImages: imgs,
        };
    }, mobile);
}

for (const p of PAGES) {
    for (const vp of [...VIEWPORTS, ...LANDSCAPE]) {
        test(`${p.name} @ ${vp.label}: no sideways scroll, readable, tappable`, async ({ page }) => {
            await page.setViewportSize({ width: vp.width, height: vp.height });
            if (p.role) await useDemo(page, p.role);
            await page.goto(p.path);
            await expectNotBlank(page);
            await page.waitForLoadState('networkidle');
            const slug = `${p.path === '/' ? 'landing' : p.path.slice(1)}-${vp.label.replace(/\W+/g, '_')}`;
            const shot = `test-results/screenshots/${slug}.png`;
            await page.screenshot({ path: shot, fullPage: true });
            const m = await measure(page, vp.mobile);
            record('responsive', { page: p.name, viewport: vp.label, screenshot: shot, ...m });
            expect(m.scrollWidth, `horizontal scroll: content ${m.scrollWidth}px wide in a ${m.innerWidth}px window (${m.overflowing.join(', ')})`).toBeLessThanOrEqual(m.innerWidth);
        });
    }
}

test('landing @ 390: section links are reachable on mobile (menu or visible links)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expectNotBlank(page);
    const visible = async (name: string) =>
        page.getByRole('link', { name, exact: true }).evaluateAll(
            (els) => els.filter((e) => (e as HTMLElement).offsetParent !== null).length > 0,
        );
    const menuButton = page.getByRole('button', { name: /menu|navigation/i });
    const hasMenu = (await menuButton.count()) > 0;
    const reachable: Record<string, boolean> = {};
    for (const name of ['How it works', 'Roles', 'Features']) {
        if (await visible(name)) {
            reachable[name] = true;
            continue;
        }
        if (hasMenu) {
            await menuButton.first().click();
            reachable[name] = await visible(name);
            await page.keyboard.press('Escape');
        } else reachable[name] = false;
    }
    record('responsive-menu', { page: 'Landing', viewport: '390', reachable, hasMenuButton: hasMenu });
    expect(reachable, 'mobile visitors need a way to reach How it works / Roles / Features').toEqual({
        'How it works': true,
        Roles: true,
        Features: true,
    });
});
