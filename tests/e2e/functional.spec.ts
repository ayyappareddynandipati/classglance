import { expect, test, type Page } from '@playwright/test';
import { API, ADMIN, PAGES, demoSessions, expectNotBlank, loginAsAdmin, useDemo, watch } from './helpers';

// Known, expected noise: a deliberate 401 from the wrong-password test and mocked failures.
const EXPECTED = [/\/auth\/token/, /qa-mock/];

test.describe('Pages and navigation', () => {
    for (const p of PAGES) {
        test(`@core ${p.name} loads with 200 and is not blank`, async ({ page, browserName }) => {
            const w = watch(page, p.name, browserName);
            if (p.role) await useDemo(page, p.role);
            const res = await page.goto(p.path);
            expect(res?.status()).toBe(200);
            await expectNotBlank(page);
            await expect(page).toHaveURL(new RegExp(`${p.path}$`));
            w.flush();
        });
    }

    test('@core unknown route shows the 404 page with a way home', async ({ page }) => {
        await page.goto('/this-page-does-not-exist');
        await expect(page).toHaveTitle(/Page not found/);
        await expectNotBlank(page);
        await page.getByRole('link', { name: 'Back to Home' }).click();
        await expect(page).toHaveURL(/\/$/);
    });

    test('landing: every link resolves (anchors exist, routes answer 200)', async ({ page, request }) => {
        await page.goto('/');
        await expectNotBlank(page);
        const hrefs = await page.$$eval('a[href]', (as) => [...new Set(as.map((a) => a.getAttribute('href')!))]);
        expect(hrefs.length).toBeGreaterThan(0);
        for (const href of hrefs) {
            if (href.startsWith('#')) {
                expect(await page.locator(href).count(), `anchor target ${href}`).toBeGreaterThan(0);
            } else if (href.startsWith('/')) {
                expect((await request.get(href)).status(), href).toBe(200);
            }
        }
    });

    test('@core landing: "Sign in" goes to the login page', async ({ page }) => {
        await page.goto('/');
        await page.getByRole('link', { name: /sign in/i }).first().click();
        await expect(page).toHaveURL(/\/login$/);
    });

    test('browser back/forward and refresh work on every route', async ({ page }) => {
        await useDemo(page, 'admin');
        await page.goto('/');
        await page.goto('/login');
        await page.goto('/admin');
        await expectNotBlank(page);
        await page.goBack();
        await expect(page).toHaveURL(/\/login$/);
        await page.goForward();
        await expect(page).toHaveURL(/\/admin$/);
        for (const p of PAGES) {
            await page.goto(p.path);
            await page.reload();
            await expectNotBlank(page);
        }
    });
});

test.describe('Login form and auth', () => {
    test('@core wrong password shows an error and stays on /login', async ({ page, browserName }) => {
        const w = watch(page, 'Login', browserName);
        await page.goto('/login');
        await page.getByLabel('Username').fill('admin');
        await page.getByLabel(/^Password/).fill('wrong-password');
        await page.getByRole('button', { name: /^sign in$/i }).click();
        await expect(page.getByText('Invalid username or password')).toBeVisible();
        await expect(page).toHaveURL(/\/login$/);
        w.flush(EXPECTED);
    });

    test('empty submit is blocked with required-field validation', async ({ page }) => {
        await page.goto('/login');
        await page.getByRole('button', { name: /^sign in$/i }).click();
        await expect(page).toHaveURL(/\/login$/);
        const missing = await page.getByLabel('Username').evaluate((el: HTMLInputElement) => el.validity.valueMissing);
        expect(missing, 'username must be marked required').toBe(true);
    });

    test('very long and special-character input is handled without crashing', async ({ page }) => {
        const errors: string[] = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.goto('/login');
        await page.getByLabel('Username').fill('ü😀\'"<>&%;--' + 'x'.repeat(5000));
        await page.getByLabel(/^Password/).fill('p'.repeat(5000));
        await page.getByRole('button', { name: /^sign in$/i }).click();
        await expect(page.getByText(/Invalid username or password|An error occurred/)).toBeVisible();
        expect(errors).toEqual([]);
    });

    test('@core valid login reaches the admin dashboard, survives reload, and logs out', async ({ page }) => {
        await loginAsAdmin(page);
        await expect(page.getByRole('tab', { name: 'Students' })).toBeVisible();
        await page.reload();
        await expect(page).toHaveURL(/\/admin$/);
        await expect(page.getByRole('tab', { name: 'Students' })).toBeVisible();
        await page.getByRole('button', { name: 'Logout' }).first().click();
        await expect(page).toHaveURL(/\/login$/);
        await page.goto('/admin');
        await expect(page).toHaveURL(/\/login$/);
    });

    for (const path of ['/admin', '/faculty', '/student']) {
        test(`@core ${path} redirects to /login when logged out`, async ({ page }) => {
            await page.goto(path);
            await expect(page).toHaveURL(/\/login$/);
        });
    }

    test('password is masked and the eye button toggles it', async ({ page }) => {
        await page.goto('/login');
        const pw = page.getByLabel(/^Password/);
        await expect(pw).toHaveAttribute('type', 'password');
        await page.getByRole('button', { name: 'Show password' }).click();
        await expect(pw).toHaveAttribute('type', 'text');
        await page.getByRole('button', { name: 'Hide password' }).click();
        await expect(pw).toHaveAttribute('type', 'password');
    });

    test('forgot-password dialog opens, Esc closes it, and clicking outside closes it', async ({ page }) => {
        await page.goto('/login');
        await page.getByRole('button', { name: 'Forgot Password?' }).click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toBeHidden();
        await page.getByRole('button', { name: 'Forgot Password?' }).click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await page.mouse.click(5, 5);
        await expect(page.getByRole('dialog')).toBeHidden();
    });

    test('forgot-password: an invalid email is not sent to the server', async ({ page }) => {
        const sent: string[] = [];
        page.on('request', (r) => r.url().includes('/auth/request-otp') && sent.push(r.postData() || ''));
        await page.goto('/login');
        await page.getByRole('button', { name: 'Forgot Password?' }).click();
        const dialog = page.getByRole('dialog');
        await dialog.getByLabel('Username').fill('admin');
        await dialog.getByLabel('Registered Email').fill('not-an-email');
        await dialog.getByRole('button', { name: /send|request|otp/i }).first().click();
        await page.waitForTimeout(1500);
        expect(sent, 'invalid email should be caught before calling the API').toEqual([]);
    });
});

test.describe('Live demo', () => {
    for (const role of ['Admin', 'Faculty', 'Student'] as const) {
        test(`@core demo button opens the ${role} dashboard in read-only mode`, async ({ page, browserName }) => {
            const w = watch(page, `${role} demo`, browserName);
            await page.goto('/');
            await page.getByRole('button', { name: new RegExp(`^${role}`) }).click();
            await expect(page).toHaveURL(new RegExp(`/${role.toLowerCase()}$`), { timeout: 30_000 });
            await expect(page.getByText('Read-only demo mode — changes are disabled.')).toBeVisible();
            await expectNotBlank(page);
            w.flush();
        });
    }

    test('@core demo banner switches roles and Exit Demo returns home', async ({ page }) => {
        await useDemo(page, 'admin');
        await page.goto('/admin');
        const banner = page.getByLabel('Read-only demo banner');
        await banner.getByRole('button', { name: 'Faculty' }).click();
        await expect(page).toHaveURL(/\/faculty$/);
        await banner.getByRole('button', { name: 'Student' }).click();
        await expect(page).toHaveURL(/\/student$/);
        await page.getByRole('button', { name: 'Exit Demo' }).click();
        await expect(page).toHaveURL(/\/$/);
        await page.goto('/admin');
        await expect(page).toHaveURL(/\/login$/);
    });

    test('@core faculty sample class photo: real recognition finds 5 students, nothing saved', async ({ page }) => {
        await useDemo(page, 'faculty');
        await page.goto('/faculty');
        await page.getByRole('button', { name: 'Try on sample class photo' }).click();
        const note = page.getByText('these students would be marked Present. Nothing was saved.');
        await expect(note).toBeVisible({ timeout: 45_000 });
        const log = page.getByRole('region', { name: 'Attendance log' });
        for (const name of ['Karthik Selvam', 'Amara Okafor', 'Rohan Malhotra', 'David Leota', 'Priya Reddy']) {
            await expect(log.getByRole('listitem').filter({ hasText: name })).toContainText(/\d+%Present/);
        }
        await expect(page.getByRole('button', { name: 'View Students Detected list' })).toContainText('5');
        await expect(page.getByRole('button', { name: 'View Total Logs list' })).toContainText('5 (preview)');

        await page.getByRole('button', { name: 'Clear preview' }).click();
        await expect(note).toBeHidden();
        await expect(log.getByRole('listitem')).toHaveCount(0);
    });

    test('a write in the demo shows the read-only toast', async ({ page }) => {
        await useDemo(page, 'admin');
        await page.goto('/admin');
        await page.getByRole('tab', { name: 'Sections' }).click();
        await page.getByRole('button', { name: 'Add Section' }).first().click();
        const dialog = page.getByRole('dialog');
        await dialog.getByLabel('Year').fill('1st Year');
        await dialog.getByLabel('Branch').fill('ECE');
        await dialog.getByLabel('Section', { exact: true }).fill('Z');
        await dialog.getByRole('button', { name: 'Create Section' }).click();
        await expect(page.getByText('Read-only demo: changes are disabled. Explore as much as you like.')).toBeVisible();
    });

    test('demo admin: every tab opens without errors', async ({ page, browserName }) => {
        const w = watch(page, 'Admin dashboard (demo)', browserName);
        await useDemo(page, 'admin');
        await page.goto('/admin');
        for (const tab of ['Students', 'Sections', 'Faculty', 'Analytics', 'Timetable', 'Audit Log']) {
            await page.getByRole('tab', { name: tab }).click();
            await expect(page.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true');
            await expectNotBlank(page);
        }
        w.flush();
    });

    test('demo faculty: every tab opens without errors', async ({ page, browserName }) => {
        const w = watch(page, 'Faculty dashboard (demo)', browserName);
        await useDemo(page, 'faculty');
        await page.goto('/faculty');
        for (const tab of ['Live Session', 'Past Sessions', 'Analytics', 'Requests']) {
            await page.getByRole('tab', { name: tab }).click();
            await expect(page.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true');
        }
        w.flush();
    });

    test('demo admin: student search filters the list', async ({ page }) => {
        await useDemo(page, 'admin');
        await page.goto('/admin');
        await expect(page.getByText('Priya Reddy').first()).toBeVisible();
        await page.getByPlaceholder('Search students').fill('Karthik');
        await expect(page.getByText('Karthik Selvam').first()).toBeVisible();
        await expect(page.getByText('Priya Reddy')).toHaveCount(0);
        await page.getByPlaceholder('Search students').fill('zzz-no-match');
        await expect(page.getByText('Karthik Selvam')).toHaveCount(0);
    });

    test('demo student: leave/correction modal needs a reason, saves nothing, and Esc closes it', async ({ page }) => {
        const sent: string[] = [];
        page.on('request', (r) => r.method() === 'POST' && r.url().endsWith('/attendance/requests') && sent.push(r.url()));
        await useDemo(page, 'student');
        await page.goto('/student');
        await page.getByRole('button', { name: 'Request Leave / Correction' }).click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        await page.getByRole('button', { name: 'Submit Request' }).click();
        await expect(dialog.getByText('Write a reason for your request')).toBeVisible();
        expect(sent, 'a request without a reason is not sent').toEqual([]);

        await dialog.getByLabel(/^Reason/).fill('Fever');
        await page.getByRole('button', { name: 'Submit Request' }).click();
        await expect(page.getByText('Read-only demo: changes are disabled. Explore as much as you like.')).toBeVisible();
        await expect(dialog.getByLabel(/^Reason/)).toHaveValue('Fever');
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toBeHidden();
    });
});

test.describe('Demo login and real login', () => {
    const startDemo = async (page: Page, role: string) => {
        await page.getByRole('button', { name: new RegExp(`^${role}`) }).click();
        await expect(page).toHaveURL(new RegExp(`/${role.toLowerCase()}$`), { timeout: 30_000 });
        await expect(page.getByLabel('Read-only demo banner')).toBeVisible();
    };

    test('@core refresh keeps the demo open; closing the tab ends it', async ({ page, context }) => {
        await page.goto('/');
        await startDemo(page, 'Faculty');
        await page.reload();
        await expect(page).toHaveURL(/\/faculty$/);
        await expect(page.getByLabel('Read-only demo banner')).toBeVisible();

        await page.close();
        const next = await context.newPage();
        await next.goto('/');
        for (const role of ['Admin', 'Faculty', 'Student']) {
            await expect(next.getByRole('button', { name: new RegExp(`^${role}`) })).toBeVisible();
        }
        await expect(next.getByRole('link', { name: /Dashboard/ })).toHaveCount(0);
        await next.getByRole('link', { name: 'Sign in' }).first().click();
        await expect(next.getByLabel('Username')).toBeVisible();
        await next.goto('/faculty');
        await expect(next).toHaveURL(/\/login$/);
    });

    test('@core with a demo open, home still offers "Sign in", and a wrong password does not end the demo', async ({ page }) => {
        await page.goto('/');
        await startDemo(page, 'Admin');
        await page.goto('/');
        await expect(page.getByRole('link', { name: /Dashboard/ })).toHaveCount(0);
        await page.getByRole('link', { name: 'Sign in' }).first().click();
        await page.getByLabel('Username').fill('nobody-here');
        await page.getByLabel(/^Password/).fill('wrong-password');
        await page.getByRole('button', { name: /^sign in$/i }).click();
        await expect(page.getByText('Invalid username or password')).toBeVisible();
        await expect(page).toHaveURL(/\/login$/);
        await page.goto('/admin');
        await expect(page.getByLabel('Read-only demo banner')).toBeVisible();
    });

    test('@core a demo never signs out a real login, and Exit Demo returns to it', async ({ page, context }) => {
        await loginAsAdmin(page);
        const demoTab = await context.newPage();
        await demoTab.goto('/login');
        await startDemo(demoTab, 'Admin');

        await page.reload();
        await expect(page).toHaveURL(/\/admin$/);
        await expect(page.getByRole('button', { name: 'Logout' })).toBeVisible();
        await expect(page.getByLabel('Read-only demo banner')).toHaveCount(0);

        await demoTab.getByRole('button', { name: 'Exit Demo' }).click();
        await expect(demoTab).toHaveURL(/\/$/);
        await demoTab.getByRole('link', { name: 'Open Dashboard' }).first().click();
        await expect(demoTab).toHaveURL(/\/admin$/);
        await expect(demoTab.getByRole('button', { name: 'Logout' })).toBeVisible();
    });

    test('@core a real sign-in ends the demo in that tab and stays signed in after the tab is closed', async ({ page, context }) => {
        await page.goto('/');
        await startDemo(page, 'Student');
        await loginAsAdmin(page);
        await expect(page.getByLabel('Read-only demo banner')).toHaveCount(0);
        await page.close();
        const next = await context.newPage();
        await next.goto('/');
        await expect(next.getByRole('link', { name: 'Open Dashboard' }).first()).toBeVisible();
    });

    test('@core a demo login saved by the old version is removed', async ({ page, request }) => {
        const { admin } = await demoSessions(request);
        await page.goto('/');
        await page.evaluate((token) => {
            const old = { admin: { token, username: 'demo_admin', role: 'admin', first_login: false, readOnly: true } };
            localStorage.setItem('auth_sessions_v1', JSON.stringify(old));
            localStorage.setItem('active_role_v1', 'admin');
        }, admin.access_token);
        await page.reload();
        await expect(page.getByRole('link', { name: 'Sign in' }).first()).toBeVisible();
        await expect(page.getByRole('link', { name: /Dashboard/ })).toHaveCount(0);
        expect(await page.evaluate(() => localStorage.getItem('auth_sessions_v1'))).toBe('{}');
    });
});

test.describe('CRUD as a real admin (throwaway test database)', () => {
    test('@core create, edit and delete a section; the list updates each time', async ({ page, browserName }) => {
        page.on('dialog', (d) => d.accept());
        const code = { chromium: 'C', firefox: 'F', webkit: 'W' }[browserName] ?? 'X';
        await loginAsAdmin(page);
        await page.getByRole('tab', { name: 'Sections' }).click();
        await page.getByRole('button', { name: 'Add Section' }).first().click();
        let dialog = page.getByRole('dialog');
        await dialog.getByLabel('Year').fill('2nd Year');
        await dialog.getByLabel('Branch').fill('QA');
        await dialog.getByLabel('Section', { exact: true }).fill(code);
        await dialog.getByRole('button', { name: 'Create Section' }).click();
        const row = page.getByRole('row').filter({ hasText: `2nd Year - QA - ${code}` });
        await expect(row).toBeVisible();

        await row.getByRole('button').nth(1).click(); // View, Edit, Delete
        dialog = page.getByRole('dialog');
        await dialog.getByLabel('Branch').fill('QAE');
        await dialog.getByRole('button', { name: 'Update Section' }).click();
        const edited = page.getByRole('row').filter({ hasText: `2nd Year - QAE - ${code}` });
        await expect(edited).toBeVisible();

        await edited.getByRole('button').nth(2).click();
        await expect(page.getByRole('row').filter({ hasText: `QAE - ${code}` })).toHaveCount(0);
    });
});

test.describe('Error and empty states', () => {
    test('@core demo login failure shows a message instead of crashing', async ({ page }) => {
        await page.route('**/auth/demo-login', (r) => r.abort());
        await page.goto('/');
        await page.getByRole('button', { name: /^Admin/ }).click();
        await expect(page.getByText('The live demo is not available right now.')).toBeVisible();
        await expect(page).toHaveURL(/\/$/);
    });

    test('API 500 on the admin dashboard does not crash the page', async ({ page }) => {
        const errors: string[] = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await useDemo(page, 'admin');
        await page.route(`${API}/**`, (r) =>
            r.request().method() === 'GET'
                ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"detail":"qa-mock failure"}' })
                : r.continue(),
        );
        await page.goto('/admin');
        await expect(page.getByRole('tab', { name: 'Students' })).toBeVisible();
        expect(errors, 'uncaught exceptions').toEqual([]);
        const text = await page.locator('body').innerText();
        expect(text.length).toBeGreaterThan(20);
    });

    test('API 500 on login shows a generic error', async ({ page }) => {
        await page.route('**/auth/token', (r) =>
            r.fulfill({ status: 500, contentType: 'application/json', body: '{"detail":"qa-mock"}' }),
        );
        await page.goto('/login');
        await page.getByLabel('Username').fill(ADMIN.username);
        await page.getByLabel(/^Password/).fill(ADMIN.password);
        await page.getByRole('button', { name: /^sign in$/i }).click();
        await expect(page.getByText(/An error occurred|Invalid username or password/)).toBeVisible();
    });

    test('empty search shows an empty state', async ({ page }) => {
        await useDemo(page, 'admin');
        await page.goto('/admin');
        await page.getByRole('tab', { name: 'Sections' }).click();
        await page.getByPlaceholder('Search sections').fill('zzz-no-match');
        await expect(page.getByText('No sections found')).toBeVisible();
    });
});
