import { expect, test } from '@playwright/test';
import { API, agree, demoSessions, loginAsAdmin, pick, row, signIn, tab, watchMessages } from './helpers';

/**
 * The whole app with real admin, teacher and student logins (not the demo) on the throwaway database.
 * The steps build on each other, so they run in order. The camera is a test camera: it shows the
 * sample class photo, and the real face recognition works on it.
 */
test.describe.configure({ mode: 'serial', retries: 0 });
test.setTimeout(120_000);
test.use({ actionTimeout: 15_000 });

const SECTION = '4th Year - RL - A';
const TEACHER = { username: 'rl.teacher', first: 'Faculty@123', password: 'Teacher-pass-1' };
const PASSWORD = 'Student-pass-1';
const PASSWORD_CHANGED = 'Password changed successfully! Please login again with your new password.';
// Karthik and Priya are in front of the camera. Asha is not.
const KARTHIK = { name: 'Karthik RL', roll: 'RL001', demoName: 'Karthik Selvam' };
const PRIYA = { name: 'Priya RL', roll: 'RL002', demoName: 'Priya Reddy' };
const ASHA = { name: 'Asha RL', roll: 'RL003' };

const localDay = (days) => {
    const d = new Date(Date.now() + days * 86_400_000);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};
const shown = (day) => day.split('-').reverse().join('/');

/** One JPEG with only this student's face, cut out of the sample class photo. */
async function facePhoto(page, demoName) {
    const { faculty } = await demoSessions(page.request);
    const photo = await (await page.request.get('/demo/class-photo.jpg')).body();
    const res = await page.request.post(`${API}/attendance/demo-preview`, {
        headers: { Authorization: `Bearer ${faculty.access_token}` },
        multipart: { file: { name: 'class-photo.jpg', mimeType: 'image/jpeg', buffer: photo } },
    });
    const { faces } = await res.json();
    const box = faces.find((f) => f.name === demoName).bbox;
    const base64 = await page.evaluate(async ([x, y, w, h]) => {
        const img = new Image();
        img.src = '/demo/class-photo.jpg';
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = w * 1.8;
        canvas.height = h * 1.8;
        canvas.getContext('2d').drawImage(img, x - w * 0.4, y - h * 0.4, w * 1.8, h * 1.8, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/jpeg', 0.95).split(',')[1];
    }, box);
    return { name: 'face.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') };
}

/** A camera that shows the sample class photo. */
const useTestCamera = (page) =>
    page.addInitScript(() => {
        navigator.mediaDevices.getUserMedia = async () => {
            const img = new Image();
            img.src = '/demo/class-photo.jpg';
            await img.decode();
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth;
            canvas.height = img.naturalHeight;
            const draw = () => canvas.getContext('2d').drawImage(img, 0, 0);
            draw();
            setInterval(draw, 200);
            return canvas.captureStream(5);
        };
    });

test.describe('Real admin, teacher and student', () => {
    test('admin: section, teacher, students, faces and timetable', async ({ page }) => {
        const messages = await watchMessages(page);
        await loginAsAdmin(page);
        const dialog = page.getByRole('dialog');

        // Section
        await tab(page, 'Sections');
        await page.getByRole('button', { name: 'Add Section' }).first().click();
        await dialog.getByRole('button', { name: 'Create Section' }).click();
        await expect(dialog.getByText('Year is required')).toBeVisible();
        await dialog.getByLabel('Year').fill('4th Year');
        await dialog.getByLabel('Branch').fill('RL');
        await dialog.getByLabel('Section', { exact: true }).fill('A');
        await dialog.getByRole('button', { name: 'Create Section' }).click();
        await expect(row(page, SECTION)).toBeVisible();

        // Teacher
        await tab(page, 'Faculty');
        await page.getByRole('button', { name: 'Add Faculty' }).first().click();
        await dialog.getByLabel('Full Name').fill('RL Teacher');
        await expect(dialog.getByLabel(/^Username/)).toHaveValue(TEACHER.username);
        await dialog.getByLabel('Assigned Sections').fill('RL');
        await page.getByRole('option', { name: SECTION }).click();
        await page.keyboard.press('Tab'); // the list stays open to pick more; leaving the box closes it
        await dialog.getByRole('button', { name: 'Create Faculty' }).click();
        await expect(dialog.getByText('Faculty login created')).toBeVisible();
        await dialog.getByRole('button', { name: /done|close|got it/i }).click();
        await expect(row(page, TEACHER.username)).toContainText(SECTION);

        // Students: two from a file, one by hand
        await tab(page, 'Students');
        await page.getByRole('button', { name: 'Import CSV / Excel' }).click();
        const csv = `name,roll_number,email,section\n${KARTHIK.name},${KARTHIK.roll},k@example.com,${SECTION}\nPriya Old,${PRIYA.roll},,${SECTION}\n`;
        await dialog.locator('input[type=file]').setInputFiles({ name: 'students.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
        await dialog.getByRole('button', { name: 'Import', exact: true }).click();
        await expect(dialog.getByText('Imported 2 student(s), skipped 0')).toBeVisible();
        await dialog.getByRole('button', { name: 'Close' }).click();
        await expect(row(page, KARTHIK.roll)).toBeVisible();

        const addStudent = async (name, roll) => {
            await page.getByRole('button', { name: 'Add Student' }).first().click();
            await dialog.getByLabel(/^Student Name/).fill(name);
            await dialog.getByLabel(/^Roll Number/).fill(roll);
            await pick(page, dialog.getByRole('combobox', { name: /^Section/ }), SECTION);
            await dialog.getByRole('button', { name: 'Create Student' }).click();
        };
        await addStudent('Copy RL', KARTHIK.roll.toLowerCase());
        await expect(dialog.getByText(/roll number.*already/i)).toBeVisible();
        await expect(dialog.getByLabel(/^Student Name/)).toHaveValue('Copy RL');
        await dialog.getByRole('button', { name: 'Cancel' }).click();
        await expect(dialog).toBeHidden();
        for (const [name, roll] of [
            [ASHA.name, ASHA.roll],
            ['Delete Me', 'RL099'],
        ]) {
            await addStudent(name, roll);
            await expect(dialog.getByText('Student Account Created')).toBeVisible();
            await dialog.getByRole('button', { name: 'Got it' }).click();
            await expect(row(page, roll)).toBeVisible();
        }

        // Edit and delete
        await row(page, PRIYA.roll).getByRole('button', { name: 'Edit Student Info' }).click();
        await dialog.getByLabel(/^Student Name/).fill(PRIYA.name);
        await dialog.getByRole('button', { name: 'Save Changes' }).click();
        await expect(row(page, PRIYA.name)).toBeVisible();
        await expect.poll(() => messages).toContain('Student updated successfully');
        await row(page, 'RL099').getByRole('button', { name: 'Delete Student' }).click();
        await agree(page, 'Delete student');
        await expect(row(page, 'RL099')).toHaveCount(0);
        await expect.poll(() => messages).toContain('Student deleted successfully');

        // Faces
        for (const student of [KARTHIK, PRIYA]) {
            await row(page, student.roll).getByRole('button', { name: 'Enroll Face' }).click();
            await dialog.getByRole('button', { name: 'Upload Files' }).click();
            await dialog.locator('input[type=file]').setInputFiles(await facePhoto(page, student.demoName));
            await dialog.getByRole('button', { name: 'Enroll', exact: true }).click();
            await expect(dialog).toBeHidden({ timeout: 30_000 });
            await expect(row(page, student.roll)).toContainText('Enrolled');
        }

        // Timetable, and a clash with it
        await tab(page, 'Timetable');
        await pick(page, page.getByRole('combobox', { name: /^Section/ }).first(), SECTION);
        await pick(page, page.getByRole('combobox', { name: /^Faculty/ }).first(), TEACHER.username);
        const addSlot = async (subject) => {
            await page.getByLabel(/^Subject/).fill(subject);
            await page.getByRole('button', { name: 'Add Slot' }).click();
        };
        await addSlot('RL Networks');
        await expect(row(page, 'RL Networks')).toBeVisible();
        await addSlot('RL Clash');
        await expect(page.getByText(/This time clashes/)).toBeVisible();
        await expect(row(page, 'RL Clash')).toHaveCount(0);
    });

    test('teacher: only the own section, a camera session, manual changes and reports', async ({ page }) => {
        const messages = await watchMessages(page);
        await useTestCamera(page);
        const lists = [];
        page.on('response', async (res) => {
            if (new URL(res.url()).pathname === '/students/' && res.ok()) lists.push(await res.json());
        });
        await signIn(page, TEACHER.username, TEACHER.first, TEACHER.password);
        await expect(page.getByRole('button', { name: 'Try on sample class photo' })).toHaveCount(0);
        await expect(page.getByRole('combobox', { name: 'Select Section' })).toContainText(SECTION);
        await expect
            .poll(() =>
                lists
                    .at(-1)
                    ?.map((s) => s.roll_number)
                    .sort(),
            )
            .toEqual(['RL001', 'RL002', 'RL003']);

        // Session with the test camera
        await page.getByRole('button', { name: 'Start Session', exact: true }).click();
        const log = page.getByRole('region', { name: 'Attendance log' });
        for (const student of [KARTHIK, PRIYA]) {
            await expect(log.getByRole('listitem').filter({ hasText: student.roll })).toContainText('Present', { timeout: 45_000 });
        }
        await expect(log).not.toContainText(ASHA.roll);
        await expect(page.getByText('(preview)')).toHaveCount(0);

        // Manual change while it runs
        await pick(page, log.getByRole('combobox', { name: 'Manual Mark' }), new RegExp(ASHA.roll));
        await log.getByRole('button', { name: 'Save' }).click();
        await expect(log.getByRole('listitem').filter({ hasText: ASHA.roll })).toContainText('Present');

        await page.getByRole('button', { name: 'Stop Session' }).click();
        const dialog = page.getByRole('dialog');
        await expect(dialog.getByText('Session Summary')).toBeVisible({ timeout: 30_000 });
        await expect(dialog.getByRole('button', { name: 'Show Present Students (3)' })).toBeVisible();

        // Change it back in the summary
        await dialog.getByRole('button', { name: 'Show Present Students (3)' }).click();
        await row(dialog, ASHA.roll).getByRole('button').click();
        await expect(dialog.getByRole('button', { name: 'Show Absent Students (1)' })).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(page.getByRole('button', { name: 'Start Session', exact: true })).toBeEnabled();

        // Past session: readable name, change, reports
        await tab(page, 'Past Sessions');
        const session = row(page, SECTION).first();
        await expect(session).toContainText(`${shown(localDay(0))}, `);
        await expect(session).toContainText('RL Networks');
        await session.getByRole('button', { name: /view/i }).click();
        await expect(row(dialog, ASHA.roll)).toContainText('Absent');
        await pick(page, row(dialog, PRIYA.roll).getByRole('combobox'), 'Absent');
        await expect(row(dialog, PRIYA.roll).getByRole('cell').nth(2)).toHaveText('Absent');
        await pick(page, row(dialog, PRIYA.roll).getByRole('combobox'), 'Present');
        await expect(row(dialog, PRIYA.roll).getByRole('cell').nth(2)).toHaveText('Present');
        for (const [button, file] of [
            ['CSV', /\.csv$/],
            ['Excel', /\.xlsx$/],
        ]) {
            const download = page.waitForEvent('download');
            await dialog.getByRole('button', { name: button }).click();
            expect((await download).suggestedFilename()).toMatch(file);
        }
        await page.keyboard.press('Escape');

        await tab(page, 'Analytics');
        await expect(row(page, KARTHIK.roll)).toContainText('100');
        await expect(row(page, ASHA.roll)).toContainText('0');
        expect(messages).toEqual([PASSWORD_CHANGED]);
    });

    test('student: correction for the latest class and a leave for tomorrow', async ({ page }) => {
        const messages = await watchMessages(page);
        await signIn(page, ASHA.roll, ASHA.roll, PASSWORD);
        await expect(page.getByRole('cell', { name: 'Absent' }).first()).toBeVisible();
        const dialog = page.getByRole('dialog');
        const send = async (reason) => {
            await dialog.getByRole('button', { name: 'Submit Request' }).click();
            await expect(dialog.getByText('Write a reason for your request')).toBeVisible();
            await dialog.getByLabel(/^Reason/).fill(reason);
            await dialog.getByRole('button', { name: 'Submit Request' }).click();
        };

        await page.getByRole('button', { name: 'Request Leave / Correction' }).click();
        await pick(page, dialog.getByRole('combobox', { name: 'Request Type' }), 'Attendance Correction');
        await expect(dialog.getByLabel(/^Class Date/)).toHaveValue(localDay(0));
        await expect(dialog.getByLabel(/^Class Date/)).toHaveAttribute('max', localDay(0));
        await expect(dialog.getByRole('combobox', { name: /^Class \/ Session/ })).toContainText('RL Networks');
        await send('I was in the last row');
        await expect(dialog).toBeHidden();

        await page.getByRole('button', { name: 'Request Leave / Correction' }).click();
        await dialog.getByLabel(/^Class Date/).fill(localDay(1));
        await expect(dialog.getByText(`No class is recorded on ${shown(localDay(1))}`, { exact: false })).toBeVisible();
        await send('Family function');
        await expect(dialog).toBeHidden();
        await expect(row(page, 'Family function')).toContainText('Pending');
        await expect(row(page, 'Family function')).toContainText(shown(localDay(1)));

        // The same leave again is refused in plain words, and the form stays.
        await page.getByRole('button', { name: 'Request Leave / Correction' }).click();
        await dialog.getByLabel(/^Class Date/).fill(localDay(1));
        await send('Family function');
        await expect(dialog.getByText(/You already sent this request/)).toBeVisible();
        await expect(dialog.getByLabel(/^Reason/)).toHaveValue('Family function');
        expect(messages).toEqual([PASSWORD_CHANGED]);

        // The students list and other pages stay closed.
        const token = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('auth_sessions_v1')))[0]);
        const res = await page.request.get(`${API}/students/`, { headers: { Authorization: `Bearer ${token.token}` } });
        expect(res.status()).toBe(403);
    });

    test('teacher approves, and the student sees it', async ({ page, browser }) => {
        const messages = await watchMessages(page);
        await signIn(page, TEACHER.username, TEACHER.password);
        await tab(page, 'Requests');
        for (const reason of ['I was in the last row', 'Family function']) {
            await row(page, reason).getByRole('button', { name: 'Approve' }).click();
            await expect(row(page, reason)).toContainText('Approved');
        }
        // Asha's leave for tomorrow is not a class, so nobody's percentage changed.
        await tab(page, 'Analytics');
        for (const { roll } of [KARTHIK, PRIYA, ASHA]) await expect(row(page, roll)).toContainText('100');
        await tab(page, 'Past Sessions');
        await expect(row(page, SECTION)).toHaveCount(1);
        expect(messages).toEqual([]);

        const context = await browser.newContext();
        const student = await context.newPage();
        await signIn(student, ASHA.roll, PASSWORD);
        await expect(row(student, 'I was in the last row')).toContainText('Approved');
        await expect(row(student, 'Family function')).toContainText('Approved');
        await context.close();
    });

    test('leave for the whole day excuses the student from a class held later that day', async ({ page, browser }) => {
        const context = await browser.newContext();
        const student = await context.newPage();
        await signIn(student, ASHA.roll, PASSWORD);
        await student.getByRole('button', { name: 'Request Leave / Correction' }).click();
        const form = student.getByRole('dialog');
        await expect(form.getByRole('combobox', { name: 'Class / Session' })).toContainText('Whole day (every class)');
        await form.getByLabel(/^Reason/).fill('Fever since noon');
        await form.getByRole('button', { name: 'Submit Request' }).click();
        await expect(row(student, 'Fever since noon')).toContainText('Pending');

        await useTestCamera(page);
        await signIn(page, TEACHER.username, TEACHER.password);
        await tab(page, 'Requests');
        await row(page, 'Fever since noon').getByRole('button', { name: 'Approve' }).click();
        await expect(row(page, 'Fever since noon')).toContainText('Approved');

        await tab(page, 'Live Session');
        await page.getByRole('button', { name: 'Start Session', exact: true }).click();
        const log = page.getByRole('region', { name: 'Attendance log' });
        await expect(log.getByRole('listitem').filter({ hasText: KARTHIK.roll })).toContainText('Present', { timeout: 45_000 });
        await expect(log.getByRole('listitem').filter({ hasText: ASHA.roll })).toContainText('Excused');
        await expect(log.getByRole('listitem').filter({ hasText: PRIYA.roll })).toContainText('Present', { timeout: 45_000 });
        await page.getByRole('button', { name: 'Stop Session' }).click();
        await expect(page.getByRole('dialog').getByText('Session Summary')).toBeVisible({ timeout: 30_000 });
        await page.keyboard.press('Escape');

        await student.reload();
        await expect(student.getByRole('cell', { name: 'Excused' })).toHaveCount(1);
        await tab(page, 'Analytics');
        for (const { roll } of [KARTHIK, PRIYA, ASHA]) await expect(row(page, roll)).toContainText('100');
        await context.close();
    });

    test('admin: reads the audit log and deletes the teacher, students and section', async ({ page }) => {
        const messages = await watchMessages(page);
        await loginAsAdmin(page);
        await tab(page, 'Audit Log');
        await page.getByLabel('Search').fill(TEACHER.username);
        await expect(row(page, ASHA.roll).first()).toBeVisible();
        await tab(page, 'Faculty');
        await row(page, TEACHER.username).getByRole('button', { name: 'Delete' }).click();
        await agree(page, 'Delete faculty');
        await expect(row(page, TEACHER.username)).toHaveCount(0);
        // A section with students is refused, and stays.
        const deleteSection = async () => {
            await tab(page, 'Sections');
            await row(page, SECTION).getByRole('button', { name: 'Delete' }).click();
            await agree(page, 'Delete section');
        };
        await deleteSection();
        await expect.poll(() => messages.join()).toMatch(/students/i);
        await expect(row(page, SECTION)).toBeVisible();
        await tab(page, 'Students');
        for (const { roll } of [KARTHIK, PRIYA, ASHA]) {
            await row(page, roll).getByRole('button', { name: 'Delete Student' }).click();
            await agree(page, 'Delete student');
            await expect(row(page, roll)).toHaveCount(0);
        }
        await deleteSection();
        await expect(row(page, SECTION)).toHaveCount(0);
    });
});
