import { devices, expect, test, type Locator, type Page } from '@playwright/test';
import { useDemo } from './helpers';

// Headless Chromium hides scroll bars. This test is about them, so they must be real.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

/** The width left for the page, the place of the title and header, and how far the page is scrolled. */
const layout = (page: Page) =>
    page.evaluate(() => ({
        pageWidth: document.documentElement.clientWidth,
        barWidth: window.innerWidth - document.documentElement.clientWidth,
        headerRight: document.querySelector('header')!.getBoundingClientRect().right,
        titleLeft: document.querySelector('h1,h2,h3,h4')!.getBoundingClientRect().left,
        bodyPadding: getComputedStyle(document.body).paddingRight,
        scrolled: window.scrollY,
    }));

async function opensWithoutMoving(page: Page, opener: Locator, popup: Locator) {
    const before = await layout(page);
    expect(before.barWidth, 'the page has a scroll bar to begin with').toBeGreaterThan(0);
    await opener.click();
    await expect(popup).toBeVisible();
    expect({ ...(await layout(page)), scrolled: 0 }).toEqual({ ...before, scrolled: 0 });
    await page.keyboard.press('Escape');
    await expect(popup).toBeHidden();
    expect({ ...(await layout(page)), scrolled: 0 }).toEqual({ ...before, scrolled: 0 });
}

test('dropdowns, menus and dialogs keep the page scroll bar and do not move the page', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 500 });
    await useDemo(page, 'admin');
    await page.goto('/admin');
    await expect(page.getByText('Priya Reddy').first()).toBeVisible();
    const list = page.getByRole('listbox');
    const dialog = page.getByRole('dialog');
    await opensWithoutMoving(page, page.getByRole('combobox', { name: 'Section' }), list);
    await opensWithoutMoving(page, page.getByRole('button', { name: 'Add Student' }), dialog);
    await opensWithoutMoving(page, page.getByRole('button', { name: 'Import CSV / Excel' }), dialog);

    await useDemo(page, 'student');
    await page.getByLabel('Read-only demo banner').getByRole('button', { name: 'Student' }).click();
    await expect(page.getByText('Recent Activity')).toBeVisible();
    await opensWithoutMoving(page, page.getByRole('button', { name: 'Request Leave / Correction' }), dialog);
    await opensWithoutMoving(page, page.getByRole('combobox', { name: 'Status' }), list);
});

test('on a phone the page still scrolls, and a long dialog scrolls by itself', async ({ browser }) => {
    const context = await browser.newContext({ ...devices['Pixel 5'], viewport: { width: 393, height: 480 } });
    const page = await context.newPage();
    await useDemo(page, 'admin');
    await page.goto('/admin');
    await expect(page.getByText('Priya Reddy').first()).toBeAttached();

    const cdp = await context.newCDPSession(page);
    const swipeUp = async () => {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 190, y: 350 }] });
        for (let y = 330; y >= 150; y -= 20) {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 190, y }] });
            await page.waitForTimeout(16);
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.waitForTimeout(700); // the page glides to a stop
    };
    await swipeUp();
    const scrolled = await page.evaluate(() => window.scrollY);
    expect(scrolled, 'the page scrolls').toBeGreaterThan(100);

    await page.getByRole('button', { name: 'Add Student' }).click();
    const content = page.getByRole('dialog').locator('.MuiDialogContent-root');
    await expect(content).toBeVisible();
    await page.waitForTimeout(400); // the dialog fades in
    const pageBefore = await page.evaluate(() => window.scrollY);
    await swipeUp();
    expect(await content.evaluate((el) => el.scrollTop), 'the dialog scrolls').toBeGreaterThan(20);
    expect(await page.evaluate(() => window.scrollY), 'the page behind stays').toBe(pageBefore);

    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await swipeUp();
    expect(await page.evaluate(() => window.scrollY), 'the page scrolls again').toBeGreaterThan(pageBefore);
    await context.close();
});
