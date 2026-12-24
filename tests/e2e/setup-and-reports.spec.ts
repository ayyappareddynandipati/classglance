import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { acceptDialogs, loginAsAdmin, pick, row, signIn, tab, useDemo } from './helpers';

test.use({ actionTimeout: 15_000 });

test('real admin: imports sections and teachers, edits a section and resets a password', async ({ page, browser }) => {
    test.setTimeout(120_000);
    const messages = acceptDialogs(page);
    await loginAsAdmin(page);
    const dialog = page.getByRole('dialog');
    const importFile = async (name: string, csv: string, result: RegExp) => {
        await page.getByRole('button', { name: 'Import CSV / Excel' }).click();
        await dialog.locator('input[type=file]').setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(csv) });
        await dialog.getByRole('button', { name: 'Import', exact: true }).click();
        await expect(dialog.getByText(result)).toBeVisible();
        await dialog.getByRole('button', { name: 'Close' }).click();
        await expect(dialog).toBeHidden();
    };

    // Sections: two new ones and one that is there twice
    await tab(page, 'Sections');
    await importFile('sections.csv', 'year,branch,section\n1st Year,IM,A\n1st Year,IM,B\n1st Year,im,a\n', /Imported 2 .*skipped 1/);
    await expect(row(page, '1st Year - IM - A')).toBeVisible();

    // Teachers: one good row and one with an unknown section
    await tab(page, 'Faculty');
    await importFile(
        'faculty.csv',
        'username,full_name,password,email,sections\n' +
            'im.teacher,Import Teacher,Import@123,im@example.com,"1st Year - IM - A, 1st Year - IM - B"\n' +
            'im.wrong,Wrong Teacher,Import@123,,No Such Section\n',
        /Imported 1 .*skipped 1/,
    );
    await expect(row(page, 'im.teacher')).toContainText('1st Year - IM - B');
    await expect(row(page, 'im.wrong')).toHaveCount(0);

    // Edit a section: a name that is taken is refused, a new one is saved
    await tab(page, 'Sections');
    await row(page, '1st Year - IM - B').getByRole('button', { name: 'Edit' }).click();
    await dialog.getByLabel('Section', { exact: true }).fill('A');
    await dialog.getByRole('button', { name: 'Update Section' }).click();
    await expect(dialog.getByText(/already exists/)).toBeVisible();
    await dialog.getByLabel('Section', { exact: true }).fill('C');
    await dialog.getByRole('button', { name: 'Update Section' }).click();
    await expect(row(page, '1st Year - IM - C')).toBeVisible();
    await expect(row(page, '1st Year - IM - B')).toHaveCount(0);
    await tab(page, 'Faculty');
    await expect(row(page, 'im.teacher')).toContainText('1st Year - IM - C');

    // Reset the password: the old one stops working, the new one must be changed at the first login
    await row(page, 'im.teacher').getByRole('button', { name: 'Reset Password' }).click();
    await dialog.getByLabel(/^New Password/).fill('Reset-pass-9');
    await dialog.getByRole('button', { name: 'Reset Password' }).click();
    await expect(dialog).toBeHidden();
    expect(messages.join()).toMatch(/password/i);

    const context = await browser.newContext();
    const teacher = await context.newPage();
    acceptDialogs(teacher);
    await teacher.goto('/login');
    await teacher.getByLabel('Username').fill('im.teacher');
    await teacher.getByLabel(/^Password/).fill('Import@123');
    await teacher.getByRole('button', { name: /^sign in$/i }).click();
    await expect(teacher.getByText(/incorrect|invalid/i)).toBeVisible();
    await signIn(teacher, 'im.teacher', 'Reset-pass-9', 'My-own-pass-9');
    await teacher.getByRole('combobox', { name: 'Select Section' }).click();
    await expect(teacher.getByRole('option')).toHaveText([/1st Year - IM - A/, /1st Year - IM - C/]);
    await context.close();
});

test('demo: every report downloads with the class in it', async ({ page }) => {
    const messages = acceptDialogs(page);
    const download = async (from: Page, button: Locator, file: RegExp) => {
        const waiting = from.waitForEvent('download');
        await button.click();
        const saved = await waiting;
        expect(saved.suggestedFilename()).toMatch(file);
        return readFile(await saved.path());
    };
    const isExcel = (content: Buffer) => expect(content.subarray(0, 2).toString()).toBe('PK');

    await useDemo(page, 'faculty');
    await page.goto('/faculty');
    await tab(page, 'Past Sessions');
    const session = row(page, 'Demo - 3rd Year - CSE - A').first();
    const csv = (await download(page, session.getByRole('button', { name: 'Download CSV' }), /\.csv$/)).toString();
    expect(csv.trim().split('\n')).toHaveLength(6); // the header and 5 students
    expect(csv).toContain('Karthik Selvam');
    await session.getByRole('button', { name: 'View Logs' }).click();
    const dialog = page.getByRole('dialog');
    expect((await download(page, dialog.getByRole('button', { name: 'CSV' }), /\.csv$/)).toString()).toBe(csv);
    isExcel(await download(page, dialog.getByRole('button', { name: 'Excel' }), /\.xlsx$/));
    await page.keyboard.press('Escape');

    await page.getByLabel('Read-only demo banner').getByRole('button', { name: 'Admin' }).click();
    await tab(page, 'Analytics');
    const analytics = await download(page, page.getByRole('button', { name: 'Export CSV' }), /\.csv$/);
    expect(analytics.toString()).toContain('Karthik Selvam');
    await pick(page, page.getByRole('combobox').first(), /^Demo/);
    isExcel(await download(page, page.getByRole('button', { name: 'Export Register (Excel)' }), /\.xlsx$/));
    expect(messages).toEqual([]);
});
