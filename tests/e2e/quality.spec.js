import AxeBuilder from '@axe-core/playwright';
import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { PAGES, expectNotBlank, loginAsAdmin, record, useDemo, watch } from './helpers';

test.describe('Accessibility', () => {
    for (const p of PAGES) {
        test(`axe scan: ${p.name} has no critical or serious violations`, async ({ page }) => {
            if (p.role) await useDemo(page, p.role);
            await page.goto(p.path);
            await expectNotBlank(page);
            await page.waitForLoadState('networkidle');
            // Let MUI colour transitions (~250 ms) finish, or axe measures half-faded buttons.
            await page.waitForTimeout(600);
            const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice']).analyze();
            for (const v of results.violations) {
                record('a11y', {
                    page: p.name,
                    rule: v.id,
                    impact: v.impact,
                    count: v.nodes.length,
                    elements: v.nodes
                        .slice(0, 3)
                        .map((n) => n.target.join(' '))
                        .join(' | '),
                    help: v.help,
                    detail: v.nodes
                        .slice(0, 3)
                        .map((n) => `${n.html.slice(0, 120)} => ${(n.failureSummary || '').replace(/\s+/g, ' ').slice(0, 220)}`),
                });
            }
            const facts = await page.evaluate(() => ({
                h1: document.querySelectorAll('h1').length,
                imgsNoAlt: [...document.images].filter((i) => !i.hasAttribute('alt')).length,
                unlabeledInputs: [...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter((el) => {
                    const id = el.id;
                    return (
                        !el.getAttribute('aria-label') &&
                        !el.getAttribute('aria-labelledby') &&
                        !(id && document.querySelector(`label[for="${id}"]`)) &&
                        !el.closest('label')
                    );
                }).length,
            }));
            record('a11y-facts', { page: p.name, ...facts });
            const severe = results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
            expect(severe.map((v) => `${v.id} (${v.impact}, ${v.nodes.length})`)).toEqual([]);
        });

        test(`one h1: ${p.name}`, async ({ page }) => {
            if (p.role) await useDemo(page, p.role);
            await page.goto(p.path);
            await expectNotBlank(page);
            await expect(page.locator('h1')).toHaveCount(1);
        });
    }

    test('keyboard: Tab moves through the landing page with a visible focus ring and no trap', async ({ page }) => {
        await page.goto('/');
        await expectNotBlank(page);
        const seen = [];
        const invisible = [];
        for (let i = 0; i < 15; i++) {
            await page.keyboard.press('Tab');
            const info = await page.evaluate(() => {
                const el = document.activeElement;
                if (!el || el === document.body) return null;
                const s = getComputedStyle(el);
                // MUI buttons draw their keyboard focus as a ripple inside the button (class Mui-focusVisible), not an outline.
                const ring =
                    (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) ||
                    s.boxShadow !== 'none' ||
                    el.classList.contains('Mui-focusVisible');
                return { id: `${el.tagName}:${(el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 25)}`, ring };
            });
            if (!info) continue;
            seen.push(info.id);
            if (!info.ring) invisible.push(info.id);
        }
        record('keyboard', { page: 'Landing', focusOrder: seen, noVisibleFocus: [...new Set(invisible)] });
        expect(new Set(seen).size, 'focus should move between several elements (no trap)').toBeGreaterThan(4);
        expect([...new Set(invisible)], 'every focused element shows a focus indicator').toEqual([]);
    });

    test('keyboard: Enter on a demo button starts the demo', async ({ page }) => {
        await page.goto('/');
        await page.getByRole('button', { name: /^Student/ }).focus();
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(/\/student$/, { timeout: 30_000 });
    });

    test('keyboard: Space toggles password visibility', async ({ page }) => {
        await page.goto('/login');
        await page.getByRole('button', { name: 'Show password' }).focus();
        await page.keyboard.press('Space');
        await expect(page.getByLabel(/^Password/)).toHaveAttribute('type', 'text');
    });
});

test.describe('Performance', () => {
    for (const p of PAGES) {
        test(`metrics: ${p.name}`, async ({ page }) => {
            if (p.role) await useDemo(page, p.role);
            await page.addInitScript(() => {
                window.__lcp = 0;
                new PerformanceObserver((list) => {
                    for (const e of list.getEntries()) window.__lcp = e.startTime;
                }).observe({ type: 'largest-contentful-paint', buffered: true });
            });
            const t0 = Date.now();
            await page.goto(p.path, { waitUntil: 'load' });
            const loadMs = Date.now() - t0;
            await expectNotBlank(page);
            await page.waitForLoadState('networkidle');
            await page.mouse.move(1, 1); // LCP is finalised on first input
            const m = await page.evaluate(() => {
                const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null;
                const res = performance.getEntriesByType('resource');
                const nav = performance.getEntriesByType('navigation')[0];
                const bytes = res.reduce((s, r) => s + (r.transferSize || r.encodedBodySize || 0), 0) + (nav?.transferSize || 0);
                const bigImages = res
                    .filter((r) => r.initiatorType === 'img' || /\.(png|jpe?g|webp|avif|gif|svg)(\?|$)/.test(r.name))
                    .filter((r) => (r.encodedBodySize || r.transferSize) > 500 * 1024)
                    .map((r) => `${r.name.split('/').pop()} ${Math.round((r.encodedBodySize || r.transferSize) / 1024)}KB`);
                return { fcp, lcp: window.__lcp || null, bytes, requests: res.length + 1, bigImages };
            });
            const flags = [];
            if ((m.lcp ?? 0) > 3000) flags.push('LCP > 3s');
            if (m.bytes > 3 * 1024 * 1024) flags.push('page > 3MB');
            if (m.bigImages.length) flags.push(`images > 500KB: ${m.bigImages.join(', ')}`);
            record('perf', { page: p.name, loadMs, ...m, flags });
            expect(flags, 'performance budget').toEqual([]);
        });
    }
});

test.describe('SEO basics', () => {
    test('public pages: title, description, viewport, favicon, lang, Open Graph', async ({ page }) => {
        const titles = [];
        for (const p of PAGES.filter((x) => !x.role)) {
            await page.goto(p.path);
            await expectNotBlank(page);
            const s = await page.evaluate(() => ({
                title: document.title,
                description: document.querySelector('meta[name="description"]')?.getAttribute('content') || '',
                viewport: !!document.querySelector('meta[name="viewport"]'),
                favicon: !!document.querySelector('link[rel~="icon"]'),
                lang: document.documentElement.lang,
                og: ['og:title', 'og:description', 'og:image', 'og:url'].filter((k) => document.querySelector(`meta[property="${k}"]`)),
            }));
            titles.push(s.title);
            record('seo', { page: p.name, ...s });
        }
        record('seo-unique-titles', { titles, unique: new Set(titles).size === titles.length });
        expect(
            titles.every((t) => t.trim().length > 0),
            'every public page has a title',
        ).toBe(true);
    });

    for (const p of PAGES.filter((x) => !x.role)) {
        test(`SEO: ${p.name} has title, meta description, viewport, favicon, lang and og:title`, async ({ page }) => {
            await page.goto(p.path);
            await expectNotBlank(page);
            await expect(page).toHaveTitle(/.+/);
            await expect(page.locator('meta[name="description"]')).toHaveCount(1);
            await expect(page.locator('meta[name="viewport"]')).toHaveCount(1);
            await expect(page.locator('link[rel~="icon"]')).toHaveCount(1);
            expect(await page.evaluate(() => document.documentElement.lang)).not.toBe('');
            await expect(page.locator('meta[property="og:title"]')).toHaveCount(1);
        });
    }

    test('SEO: link preview has its tags and a 1200x630 image under 500 KB', async ({ page, request }) => {
        await page.goto('/');
        const meta = (key) => page.locator(`meta[property="${key}"], meta[name="${key}"]`);
        const description =
            'ClassGlance takes classroom attendance from one class photo or a live webcam using face recognition. Try the free read-only demo, no sign-up needed.';
        const image = 'https://classglance.vercel.app/og-image.png';
        for (const [key, value] of Object.entries({
            description,
            author: 'Ayyappa Reddy Nandipati',
            'og:type': 'website',
            'og:url': 'https://classglance.vercel.app/',
            'og:site_name': 'ClassGlance',
            'og:title': /ClassGlance/,
            'og:description': description,
            'og:image': image,
            'og:image:width': '1200',
            'og:image:height': '630',
            'og:image:alt': /.+/,
            'twitter:card': 'summary_large_image',
            'twitter:title': /ClassGlance/,
            'twitter:description': description,
            'twitter:image': image,
        })) {
            await expect(meta(key), key).toHaveAttribute('content', value);
        }

        const res = await request.get('/og-image.png');
        expect(res.headers()['content-type']).toBe('image/png');
        const png = await res.body();
        expect(png.length).toBeLessThan(500 * 1024);
        expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    });

    test('SEO: landing and login have different titles', async ({ page }) => {
        await page.goto('/');
        const a = await page.title();
        await page.goto('/login');
        await expectNotBlank(page);
        expect(await page.title()).not.toBe(a);
    });
});

test.describe('Security basics', () => {
    test('@core XSS: <script>alert(1)</script> typed into inputs is never executed', async ({ page }) => {
        let fired = false;
        page.on('dialog', async (d) => {
            fired = true;
            await d.dismiss();
        });
        const payload = '<script>alert(1)</script><img src=x onerror=alert(1)>';
        await page.goto('/login');
        await page.getByLabel('Username').fill(payload);
        await page.getByLabel(/^Password/).fill(payload);
        await page.getByRole('button', { name: /^sign in$/i }).click();
        await expect(page.getByText(/Invalid username or password|An error occurred/)).toBeVisible();
        await useDemo(page, 'admin');
        await page.goto('/admin');
        await page.getByPlaceholder('Search students').fill(payload);
        await page.waitForTimeout(500);
        expect(fired).toBe(false);
    });

    test('XSS: a section name with HTML is shown as text, not run (real admin, test DB)', async ({ page }) => {
        let fired = false;
        page.on('dialog', async (d) => {
            fired = d.type() === 'alert' ? true : fired;
            await d.dismiss();
        });
        await loginAsAdmin(page);
        await page.getByRole('tab', { name: 'Sections' }).click();
        await page.getByRole('button', { name: 'Add Section' }).first().click();
        const dialog = page.getByRole('dialog');
        await dialog.getByLabel('Year').fill('<img src=x onerror=alert(1)>');
        await dialog.getByLabel('Branch').fill('XSS');
        await dialog.getByLabel('Section', { exact: true }).fill('Q');
        await dialog.getByRole('button', { name: 'Create Section' }).click();
        await expect(page.getByText('<img src=x onerror=alert(1)>', { exact: false }).first()).toBeVisible();
        expect(fired).toBe(false);
    });

    test('no API keys or secrets in the shipped JavaScript or the console', async ({ page, request, browserName }) => {
        const consoleText = [];
        page.on('console', (m) => consoleText.push(m.text()));
        const w = watch(page, 'Landing', browserName);
        await page.goto('/');
        await expectNotBlank(page);
        const scripts = await page.$$eval('script[src]', (s) => s.map((x) => x.src));
        let js = '';
        for (const src of scripts) js += await (await request.get(src)).text();
        const patterns = [
            ['AWS key', /AKIA[0-9A-Z]{16}/],
            ['OpenAI/Anthropic key', /\bsk-(?:ant-)?[A-Za-z0-9_-]{20,}/],
            ['Google API key', /AIza[0-9A-Za-z_-]{35}/],
            ['Private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
            ['GitHub token', /gh[pousr]_[A-Za-z0-9]{30,}/],
            ['Stripe key', /sk_live_[A-Za-z0-9]{20,}/],
            ['Supabase service role', /service_role/],
            ['SECRET_KEY value', /SECRET_KEY\s*[:=]\s*["'][^"']{8,}/],
        ];
        const found = patterns.filter(([, re]) => re.test(js) || consoleText.some((t) => re.test(t))).map(([n]) => n);
        record('security', { check: 'secrets in client JS/console', bundles: scripts.length, bytes: js.length, found });
        expect(found).toEqual([]);
        w.flush();
    });

    test('.env files are git-ignored and no secret files are tracked', async () => {
        const root = process.cwd();
        const ignored = execFileSync('git', ['check-ignore', '.env', 'backend/.env', 'frontend/.env'], { cwd: root })
            .toString()
            .trim()
            .split('\n');
        const tracked = execFileSync('git', ['ls-files'], { cwd: root }).toString().split('\n');
        const secretFiles = tracked.filter((f) => /(^|\/)\.env(\.|$)(?!example)|\.pem$|\.key$|credentials|creds/i.test(f));
        record('security', { check: '.env ignored / tracked secret files', ignored, secretFiles });
        expect(ignored).toEqual(['.env', 'backend/.env', 'frontend/.env']);
        expect(secretFiles).toEqual([]);
    });

    test('backend answers the API from the browser origin only with a valid token', async ({ request }) => {
        const anon = await request.get('http://127.0.0.1:8010/users/');
        expect(anon.status()).toBe(401);
        const bad = await request.get('http://127.0.0.1:8010/users/', { headers: { Authorization: 'Bearer forged.token.here' } });
        expect(bad.status()).toBe(401);
    });
});
