import { defineConfig, devices } from '@playwright/test';

/**
 * ClassGlance end-to-end QA suite.
 * Starts its own backend (throwaway SQLite DB, live demo on) and a production frontend build.
 *   npx playwright test            # run everything
 *   npx playwright show-report     # open the HTML report
 */
export default defineConfig({
    testDir: './tests/e2e',
    outputDir: './test-results/artifacts',
    timeout: 60_000,
    expect: { timeout: 10_000 },
    fullyParallel: false,
    workers: 2,
    retries: 1,
    reporter: [
        ['list'],
        ['html', { outputFolder: 'playwright-report', open: 'never' }],
        ['json', { outputFile: 'test-results/results.json' }],
    ],
    use: {
        baseURL: 'http://localhost:4180',
        screenshot: 'only-on-failure',
        video: 'retain-on-failure',
        trace: 'on-first-retry',
    },
    projects: [
        { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
        // Other browsers run the core flows only; layout, a11y and performance audits run on Chromium.
        { name: 'firefox', use: { ...devices['Desktop Firefox'] }, grep: /@core/ },
        { name: 'webkit', use: { ...devices['Desktop Safari'] }, grep: /@core/ },
    ],
    webServer: [
        {
            command: 'node tests/e2e/start-backend.mjs',
            url: 'http://127.0.0.1:8010/',
            timeout: 180_000,
            reuseExistingServer: !!process.env.QA_REUSE,
        },
        {
            command: 'node tests/e2e/start-frontend.mjs',
            url: 'http://localhost:4180/',
            timeout: 240_000,
            reuseExistingServer: !!process.env.QA_REUSE,
        },
    ],
});
