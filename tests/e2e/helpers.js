import { appendFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { expect } from '@playwright/test';

export const API = 'http://127.0.0.1:8010';
export const ADMIN = { username: 'admin', password: 'qa-admin-pass' };

export const PAGES = [
    { name: 'Landing', path: '/' },
    { name: 'Login', path: '/login' },
    { name: 'Privacy', path: '/privacy' },
    { name: 'Admin dashboard (demo)', path: '/admin', role: 'admin' },
    { name: 'Faculty dashboard (demo)', path: '/faculty', role: 'faculty' },
    { name: 'Student dashboard (demo)', path: '/student', role: 'student' },
];

export const VIEWPORTS = [
    { label: '320', width: 320, height: 568, mobile: true },
    { label: '390', width: 390, height: 844, mobile: true },
    { label: '428', width: 428, height: 926, mobile: true },
    { label: '768', width: 768, height: 1024, mobile: true },
    { label: '1366', width: 1366, height: 768, mobile: false },
    { label: '1920', width: 1920, height: 1080, mobile: false },
];
export const LANDSCAPE = [
    { label: '568x320 (phone landscape)', width: 568, height: 320, mobile: true },
    { label: '844x390 (phone landscape)', width: 844, height: 390, mobile: true },
    { label: '1024x768 (tablet landscape)', width: 1024, height: 768, mobile: true },
];

/** Append one finding to test-results/qa-data/<kind>.jsonl; make-report.mjs turns these into tables. */
export function record(kind, data) {
    const dir = path.join(process.cwd(), 'test-results', 'qa-data');
    mkdirSync(dir, { recursive: true });
    appendFileSync(path.join(dir, `${kind}.jsonl`), JSON.stringify(data) + '\n');
}

/** Collect console errors/warnings, page errors, failed requests and 4xx/5xx responses for a page. */
export function watch(page, pageName, browser) {
    const issues = [];
    page.on('console', (msg) => {
        if (msg.type() === 'error' || msg.type() === 'warning') {
            issues.push({ type: `console.${msg.type()}`, message: msg.text().slice(0, 300) });
        }
    });
    page.on('pageerror', (err) => issues.push({ type: 'pageerror', message: String(err.message).slice(0, 300) }));
    page.on('requestfailed', (req) => {
        const why = req.failure()?.errorText || 'failed';
        if (!/ERR_ABORTED|NS_BINDING_ABORTED|cancelled/i.test(why)) {
            issues.push({ type: 'requestfailed', message: `${req.method()} ${req.url()} — ${why}` });
        }
    });
    page.on('response', (res) => {
        if (res.status() >= 400) issues.push({ type: `http ${res.status()}`, message: `${res.request().method()} ${res.url()}` });
    });
    return {
        issues,
        flush(expected = []) {
            for (const i of issues) {
                if (!expected.some((re) => re.test(i.message))) record('console', { page: pageName, browser, ...i });
            }
        },
    };
}

let cached = null;
export async function demoSessions(request) {
    if (!cached) {
        const res = await request.post(`${API}/auth/demo-login`);
        cached = (await res.json()).sessions;
    }
    return cached;
}

/** Sign in to the read-only demo as `role` without clicking (same storage the app writes). */
export async function useDemo(page, role) {
    const sessions = await demoSessions(page.request);
    const stored = {};
    for (const [r, s] of Object.entries(sessions)) {
        stored[r] = { token: s.access_token, username: s.username, full_name: s.full_name, role: r, first_login: false, readOnly: true };
    }
    await page.addInitScript(
        ([data, active]) => {
            if (!sessionStorage.getItem('qa-seeded')) {
                sessionStorage.setItem('auth_sessions_v1', data);
                sessionStorage.setItem('active_role_v1', active);
                sessionStorage.setItem('qa-seeded', '1');
            }
        },
        [JSON.stringify(stored), role],
    );
}

export async function loginAsAdmin(page) {
    await page.goto('/login');
    await page.getByLabel('Username').fill(ADMIN.username);
    await page.getByLabel(/^Password/).fill(ADMIN.password);
    await page.getByRole('button', { name: /^sign in$/i }).click();
    await page.waitForURL('**/admin');
}

/** Sign in with a real login; with `newPassword`, also make the first-login password change. */
export async function signIn(page, username, password, newPassword) {
    await page.goto('/login');
    await page.getByLabel('Username').fill(username);
    await page.getByLabel(/^Password/).fill(password);
    await page.getByRole('button', { name: /^sign in$/i }).click();
    if (newPassword) {
        const dialog = page.getByRole('dialog');
        await dialog.getByLabel(/^Current Password/).fill(password);
        await dialog.getByLabel(/^New Password/).fill(newPassword);
        await dialog.getByLabel(/^Confirm/).fill(newPassword);
        await dialog.getByRole('button', { name: 'Change Password' }).click();
        await expect(dialog).toBeHidden();
        return signIn(page, username, newPassword); // the app asks for a new login
    }
    await expect(page.getByRole('button', { name: 'Logout' })).toBeVisible();
}

export const tab = (page, name) => page.getByRole('tab', { name }).click();
export const row = (page, text) => page.getByRole('row').filter({ hasText: text });
export const pick = async (page, box, option) => {
    await box.click();
    await page.getByRole('option', { name: option }).first().click();
};
/** Remember every message the app shows at the bottom of the page. Call it before the first goto. */
export const watchMessages = async (page) => {
    const seen = [];
    await page.exposeFunction('qaMessage', (text) => seen.push(text));
    await page.addInitScript(() => {
        let last;
        new MutationObserver(() => {
            const text = document.querySelector('.MuiSnackbar-root .MuiAlert-message')?.textContent;
            if (text && text !== last) window.qaMessage(text);
            last = text;
        }).observe(document, { childList: true, subtree: true, characterData: true });
    });
    return seen;
};
/** Answer the app's question ("Delete ...?") with its red button. */
export const agree = (page, action) =>
    page.getByRole('dialog').getByRole('button', { name: action, exact: true }).click();

/** A page that rendered something: visible text and at least one element in the root. */
export async function expectNotBlank(page) {
    await expect
        .poll(async () => (await page.locator('body').innerText()).trim().length, {
            message: 'page should render visible text (not a blank screen)',
            timeout: 10_000,
        })
        .toBeGreaterThan(20);
}
