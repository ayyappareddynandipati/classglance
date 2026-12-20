# ClassGlance — QA Test Report

Run on 2026-12-20, against localhost only: a fresh SQLite database, the backend on port 8010 and a production build of the frontend on port 4180. Tool: Playwright 1.x with axe-core. All tests ran on Chromium. Firefox and WebKit ran only the tests tagged `@core`. Each failed test was retried once.

**Overall verdict:** ✅ **Ready, after the fixes below.** Sign-in, the live demo, add/edit/delete, error handling, security and performance all pass. The audit found 3 UI bugs plus accessibility, SEO and validation gaps (bugs 1–7 in Table 4), and all 7 are now fixed and re-tested. No data-loss or security bugs were found. Still open: bug 8 (mobile tap-target and label sizes) and moderate axe notes (landmarks, heading order).

**Fixes applied after the audit (bugs 1–7, each approved). Each one was re-tested:**

| Bug | Fix | Re-test result |
|---|---|---|
| 1. Exit Demo opened Sign In | `Navbar.jsx`: navigate and clear the session inside one `React.startTransition`. React Router 7 applies route changes as a transition, so clearing the session first made PrivateRoute redirect to `/login` | 23/23 demo and logout tests pass on chromium, firefox and webkit. The real-admin Logout still goes to `/login` (that check was added to the test) |
| 2. No mobile menu on landing | `Landing.jsx`: a menu button (below 900px wide) opens a nav with How it works, Roles and Features. Each link is 44px tall and closes the menu when tapped | The mobile-menu test passes. All 27 landing tests across browsers and viewports show no new failures |
| 4. Low text contrast | `styles/theme.js` (done by another tool): darker error, warning and success colors with white text; disabled text is now #666. `Landing.jsx:478` and `Login.jsx:297`: the detection badges use `success.main`/`warning.main` instead of the hard-coded #16a34a/#d97706 (white on them was 3.3:1, now about 5:1) | Axe on a fresh build, all 5 pages run twice: 10/10 pass with **0 serious or critical issues** |
| 5. Unnamed dropdowns and progress bar | 16 dashboard dropdowns are linked to their visible labels (`InputLabel id` + `Select labelId`). The unlabelled status dropdown in the Faculty history rows is named "Mark attendance". The Student progress bar is named "Attendance percentage" | `aria-input-field-name` and `aria-progressbar-name` are no longer reported |
| 6. SEO | `index.html`: meta description, og:title, og:description, og:type, og:site_name and twitter:card. New `hooks/usePageTitle.js` gives each page its own title: "ClassGlance — Face recognition classroom attendance", "Sign in · ClassGlance", "Admin dashboard · ClassGlance" and so on. `og:image` and `og:url` wait for the live URL | All 4 SEO tests pass |
| 7. Forgot Password sent invalid emails | `Login.jsx`: the email format is checked before the API call, and an invalid one shows "Enter a valid email address, like name@college.edu" | The "invalid email is not sent to the server" test passes |
| 3. No h1 on dashboards | `PageHeader.jsx`: the title renders as `<h1>` and looks the same as before (`variant="h2"`) | 5/5 "one h1" tests pass, and axe no longer reports `page-has-heading-one` |

Also run after the fixes: frontend vitest 39/39 ✅, ESLint ✅, Prettier ✅. The tables below come from the full run **before** the fixes.

Test correction: the axe test now waits 600 ms after the page loads. Without the wait, it scanned the Faculty page while two buttons were still fading from MUI's grey disabled style to enabled, and reported a false color-contrast failure (#a6a6a6 on #e0e0e0, on buttons that were already enabled). The axe results now also record axe's explanation for each failing element.

**Top 5 issues (before the fixes; all are now fixed)**
1. Exit Demo opens the Sign In page instead of the home page (every browser).
2. On phones, the landing page's Roles and Features links are hidden and there is no menu button.
3. None of the three dashboards has an `<h1>` heading.
4. Accessibility: some text is too low-contrast, and the dropdowns and the progress bar have no accessible names.
5. SEO: no meta description and no Open Graph tags, and every page has the same title "ClassGlance".

**Run it again:** `npx playwright test`, then `npx playwright show-report`

**Table 1: Summary**

| Category | Total | Passed | Failed | Flaky | Skipped | Pass % |
|---|---|---|---|---|---|---|
| Functional | 35 | 33 | 2 | 0 | 0 | 94% |
| Cross-browser | 42 | 39 | 2 | 1 | 0 | 93% |
| Responsiveness | 46 | 45 | 1 | 0 | 0 | 98% |
| Accessibility | 13 | 5 | 8 | 0 | 0 | 38% |
| Performance | 5 | 5 | 0 | 0 | 0 | 100% |
| SEO | 4 | 1 | 3 | 0 | 0 | 25% |
| Security | 5 | 5 | 0 | 0 | 0 | 100% |
| Discovery | 5 | 5 | 0 | 0 | 0 | 100% |
| **Total** | **155** | **138** | **16** | **1** | **0** | **89%** |

**Table 2: Detailed results**

| # | Category | Page/Feature | Test Case | Browser | Viewport | Expected | Actual | Status | Severity | Screenshot |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Functional | Pages and navigation | Landing loads with 200 and is not blank | chromium | 1280×720 | Landing loads with 200 and is not blank | As expected | ✅ | — |  |
| 2 | Cross-browser | Pages and navigation | Landing loads with 200 and is not blank | firefox | 1280×720 | Landing loads with 200 and is not blank | As expected | ✅ | — |  |
| 3 | Cross-browser | Pages and navigation | Landing loads with 200 and is not blank | webkit | 1280×720 | Landing loads with 200 and is not blank | As expected | ✅ | — |  |
| 4 | Functional | Pages and navigation | Login loads with 200 and is not blank | chromium | 1280×720 | Login loads with 200 and is not blank | As expected | ✅ | — |  |
| 5 | Cross-browser | Pages and navigation | Login loads with 200 and is not blank | firefox | 1280×720 | Login loads with 200 and is not blank | As expected | ✅ | — |  |
| 6 | Cross-browser | Pages and navigation | Login loads with 200 and is not blank | webkit | 1280×720 | Login loads with 200 and is not blank | As expected | ✅ | — |  |
| 7 | Functional | Pages and navigation | Admin dashboard (demo) loads with 200 and is not blank | chromium | 1280×720 | Admin dashboard (demo) loads with 200 and is not blank | As expected | ✅ | — |  |
| 8 | Cross-browser | Pages and navigation | Admin dashboard (demo) loads with 200 and is not blank | firefox | 1280×720 | Admin dashboard (demo) loads with 200 and is not blank | As expected | ✅ | — |  |
| 9 | Cross-browser | Pages and navigation | Admin dashboard (demo) loads with 200 and is not blank | webkit | 1280×720 | Admin dashboard (demo) loads with 200 and is not blank | As expected | ✅ | — |  |
| 10 | Functional | Pages and navigation | Faculty dashboard (demo) loads with 200 and is not blank | chromium | 1280×720 | Faculty dashboard (demo) loads with 200 and is not blank | As expected | ✅ | — |  |
| 11 | Cross-browser | Pages and navigation | Faculty dashboard (demo) loads with 200 and is not blank | firefox | 1280×720 | Faculty dashboard (demo) loads with 200 and is not blank | As expected | ✅ | — |  |
| 12 | Cross-browser | Pages and navigation | Faculty dashboard (demo) loads with 200 and is not blank | webkit | 1280×720 | Faculty dashboard (demo) loads with 200 and is not blank | As expected | ✅ | — |  |
| 13 | Functional | Pages and navigation | Student dashboard (demo) loads with 200 and is not blank | chromium | 1280×720 | Student dashboard (demo) loads with 200 and is not blank | As expected | ✅ | — |  |
| 14 | Cross-browser | Pages and navigation | Student dashboard (demo) loads with 200 and is not blank | firefox | 1280×720 | Student dashboard (demo) loads with 200 and is not blank | As expected | ✅ | — |  |
| 15 | Cross-browser | Pages and navigation | Student dashboard (demo) loads with 200 and is not blank | webkit | 1280×720 | Student dashboard (demo) loads with 200 and is not blank | As expected | ✅ | — |  |
| 16 | Functional | Pages and navigation | unknown route redirects to the landing page (no 404 screen) | chromium | 1280×720 | unknown route redirects to the landing page (no 404 screen) | As expected | ✅ | — |  |
| 17 | Cross-browser | Pages and navigation | unknown route redirects to the landing page (no 404 screen) | firefox | 1280×720 | unknown route redirects to the landing page (no 404 screen) | As expected | ✅ | — |  |
| 18 | Cross-browser | Pages and navigation | unknown route redirects to the landing page (no 404 screen) | webkit | 1280×720 | unknown route redirects to the landing page (no 404 screen) | As expected | ✅ | — |  |
| 19 | Functional | Pages and navigation | landing: every link resolves (anchors exist, routes answer 200) | chromium | 1280×720 | landing: every link resolves (anchors exist, routes answer 200) | As expected | ✅ | — |  |
| 20 | Functional | Pages and navigation | landing: "Sign in" goes to the login page | chromium | 1280×720 | landing: "Sign in" goes to the login page | As expected | ✅ | — |  |
| 21 | Cross-browser | Pages and navigation | landing: "Sign in" goes to the login page | firefox | 1280×720 | landing: "Sign in" goes to the login page | As expected | ✅ | — |  |
| 22 | Cross-browser | Pages and navigation | landing: "Sign in" goes to the login page | webkit | 1280×720 | landing: "Sign in" goes to the login page | As expected | ✅ | — |  |
| 23 | Functional | Pages and navigation | browser back/forward and refresh work on every route | chromium | 1280×720 | browser back/forward and refresh work on every route | As expected | ✅ | — |  |
| 24 | Functional | Login form and auth | wrong password shows an error and stays on /login | chromium | 1280×720 | wrong password shows an error and stays on /login | As expected | ✅ | — |  |
| 25 | Cross-browser | Login form and auth | wrong password shows an error and stays on /login | firefox | 1280×720 | wrong password shows an error and stays on /login | As expected | ✅ | — |  |
| 26 | Cross-browser | Login form and auth | wrong password shows an error and stays on /login | webkit | 1280×720 | wrong password shows an error and stays on /login | As expected | ✅ | — |  |
| 27 | Functional | Login form and auth | empty submit is blocked with required-field validation | chromium | 1280×720 | empty submit is blocked with required-field validation | As expected | ✅ | — |  |
| 28 | Functional | Login form and auth | very long and special-character input is handled without crashing | chromium | 1280×720 | very long and special-character input is handled without crashing | As expected | ✅ | — |  |
| 29 | Functional | Login form and auth | valid login reaches the admin dashboard, survives reload, and logs out | chromium | 1280×720 | valid login reaches the admin dashboard, survives reload, and logs out | As expected | ✅ | — |  |
| 30 | Cross-browser | Login form and auth | valid login reaches the admin dashboard, survives reload, and logs out | firefox | 1280×720 | valid login reaches the admin dashboard, survives reload, and logs out | As expected | ✅ | — |  |
| 31 | Cross-browser | Login form and auth | valid login reaches the admin dashboard, survives reload, and logs out | webkit | 1280×720 | valid login reaches the admin dashboard, survives reload, and logs out | As expected | ✅ | — |  |
| 32 | Functional | Login form and auth | /admin redirects to /login when logged out | chromium | 1280×720 | /admin redirects to /login when logged out | As expected | ✅ | — |  |
| 33 | Cross-browser | Login form and auth | /admin redirects to /login when logged out | firefox | 1280×720 | /admin redirects to /login when logged out | As expected | ✅ | — |  |
| 34 | Cross-browser | Login form and auth | /admin redirects to /login when logged out | webkit | 1280×720 | /admin redirects to /login when logged out | As expected | ✅ | — |  |
| 35 | Functional | Login form and auth | /faculty redirects to /login when logged out | chromium | 1280×720 | /faculty redirects to /login when logged out | As expected | ✅ | — |  |
| 36 | Cross-browser | Login form and auth | /faculty redirects to /login when logged out | firefox | 1280×720 | /faculty redirects to /login when logged out | As expected | ✅ | — |  |
| 37 | Cross-browser | Login form and auth | /faculty redirects to /login when logged out | webkit | 1280×720 | /faculty redirects to /login when logged out | As expected | ✅ | — |  |
| 38 | Functional | Login form and auth | /student redirects to /login when logged out | chromium | 1280×720 | /student redirects to /login when logged out | As expected | ✅ | — |  |
| 39 | Cross-browser | Login form and auth | /student redirects to /login when logged out | firefox | 1280×720 | /student redirects to /login when logged out | As expected | ✅ | — |  |
| 40 | Cross-browser | Login form and auth | /student redirects to /login when logged out | webkit | 1280×720 | /student redirects to /login when logged out | As expected | ✅ | — |  |
| 41 | Functional | Login form and auth | password is masked and the eye button toggles it | chromium | 1280×720 | password is masked and the eye button toggles it | As expected | ✅ | — |  |
| 42 | Functional | Login form and auth | forgot-password dialog opens, Esc closes it, and clicking outside closes it | chromium | 1280×720 | forgot-password dialog opens, Esc closes it, and clicking outside closes it | As expected | ✅ | — |  |
| 43 | Functional | Login form and auth | forgot-password: an invalid email is not sent to the server | chromium | 1280×720 | forgot-password: an invalid email is not sent to the server | Error: invalid email should be caught before calling the API — expect(received).toEqual(expected) // deep equality | ❌ | High | test-results/artifacts/functional-Login-form-and--3007a-l-is-not-sent-to-the-server-chromium/test-failed-1.png |
| 44 | Functional | Live demo | demo button opens the Admin dashboard in read-only mode | chromium | 1280×720 | demo button opens the Admin dashboard in read-only mode | As expected | ✅ | — |  |
| 45 | Cross-browser | Live demo | demo button opens the Admin dashboard in read-only mode | firefox | 1280×720 | demo button opens the Admin dashboard in read-only mode | As expected | ✅ | — |  |
| 46 | Cross-browser | Live demo | demo button opens the Admin dashboard in read-only mode | webkit | 1280×720 | demo button opens the Admin dashboard in read-only mode | As expected | ✅ | — |  |
| 47 | Functional | Live demo | demo button opens the Faculty dashboard in read-only mode | chromium | 1280×720 | demo button opens the Faculty dashboard in read-only mode | As expected | ✅ | — |  |
| 48 | Cross-browser | Live demo | demo button opens the Faculty dashboard in read-only mode | firefox | 1280×720 | demo button opens the Faculty dashboard in read-only mode | As expected | ✅ | — |  |
| 49 | Cross-browser | Live demo | demo button opens the Faculty dashboard in read-only mode | webkit | 1280×720 | demo button opens the Faculty dashboard in read-only mode | As expected | ✅ | — |  |
| 50 | Functional | Live demo | demo button opens the Student dashboard in read-only mode | chromium | 1280×720 | demo button opens the Student dashboard in read-only mode | As expected | ✅ | — |  |
| 51 | Cross-browser | Live demo | demo button opens the Student dashboard in read-only mode | firefox | 1280×720 | demo button opens the Student dashboard in read-only mode | As expected | ✅ | — |  |
| 52 | Cross-browser | Live demo | demo button opens the Student dashboard in read-only mode | webkit | 1280×720 | demo button opens the Student dashboard in read-only mode | Failed once, passed on retry: Error: expect(page).toHaveURL(expected) failed — Expected pattern: /\/student$/ | ⚠️ | Low | test-results/artifacts/functional-Live-demo-core--9dcc4-dashboard-in-read-only-mode-webkit/test-failed-1.png |
| 53 | Functional | Live demo | demo banner switches roles and Exit Demo returns home | chromium | 1280×720 | demo banner switches roles and Exit Demo returns home | Error: expect(page).toHaveURL(expected) failed — Expected pattern: /\/$/ | ❌ | High | test-results/artifacts/functional-Live-demo-core--39d56--and-Exit-Demo-returns-home-chromium/test-failed-1.png |
| 54 | Cross-browser | Live demo | demo banner switches roles and Exit Demo returns home | firefox | 1280×720 | demo banner switches roles and Exit Demo returns home | Error: expect(page).toHaveURL(expected) failed — Expected pattern: /\/$/ | ❌ | High | test-results/artifacts/functional-Live-demo-core--39d56--and-Exit-Demo-returns-home-firefox/test-failed-1.png |
| 55 | Cross-browser | Live demo | demo banner switches roles and Exit Demo returns home | webkit | 1280×720 | demo banner switches roles and Exit Demo returns home | Error: expect(page).toHaveURL(expected) failed — Expected pattern: /\/$/ | ❌ | High | test-results/artifacts/functional-Live-demo-core--39d56--and-Exit-Demo-returns-home-webkit/test-failed-1.png |
| 56 | Functional | Live demo | faculty sample class photo: real recognition finds 5 students, nothing saved | chromium | 1280×720 | faculty sample class photo: real recognition finds 5 students, nothing saved | As expected | ✅ | — |  |
| 57 | Cross-browser | Live demo | faculty sample class photo: real recognition finds 5 students, nothing saved | firefox | 1280×720 | faculty sample class photo: real recognition finds 5 students, nothing saved | As expected | ✅ | — |  |
| 58 | Cross-browser | Live demo | faculty sample class photo: real recognition finds 5 students, nothing saved | webkit | 1280×720 | faculty sample class photo: real recognition finds 5 students, nothing saved | As expected | ✅ | — |  |
| 59 | Functional | Live demo | a write in the demo shows the read-only toast | chromium | 1280×720 | a write in the demo shows the read-only toast | As expected | ✅ | — |  |
| 60 | Functional | Live demo | demo admin: every tab opens without errors | chromium | 1280×720 | demo admin: every tab opens without errors | As expected | ✅ | — |  |
| 61 | Functional | Live demo | demo faculty: every tab opens without errors | chromium | 1280×720 | demo faculty: every tab opens without errors | As expected | ✅ | — |  |
| 62 | Functional | Live demo | demo admin: student search filters the list | chromium | 1280×720 | demo admin: student search filters the list | As expected | ✅ | — |  |
| 63 | Functional | Live demo | demo student: leave/correction modal opens and Esc closes it | chromium | 1280×720 | demo student: leave/correction modal opens and Esc closes it | As expected | ✅ | — |  |
| 64 | Functional | CRUD as a real admin (throwaway test database) | create, edit and delete a section; the list updates each time | chromium | 1280×720 | create, edit and delete a section; the list updates each time | As expected | ✅ | — |  |
| 65 | Cross-browser | CRUD as a real admin (throwaway test database) | create, edit and delete a section; the list updates each time | firefox | 1280×720 | create, edit and delete a section; the list updates each time | As expected | ✅ | — |  |
| 66 | Cross-browser | CRUD as a real admin (throwaway test database) | create, edit and delete a section; the list updates each time | webkit | 1280×720 | create, edit and delete a section; the list updates each time | As expected | ✅ | — |  |
| 67 | Functional | Error and empty states | demo login failure shows a message instead of crashing | chromium | 1280×720 | demo login failure shows a message instead of crashing | As expected | ✅ | — |  |
| 68 | Cross-browser | Error and empty states | demo login failure shows a message instead of crashing | firefox | 1280×720 | demo login failure shows a message instead of crashing | As expected | ✅ | — |  |
| 69 | Cross-browser | Error and empty states | demo login failure shows a message instead of crashing | webkit | 1280×720 | demo login failure shows a message instead of crashing | As expected | ✅ | — |  |
| 70 | Functional | Error and empty states | API 500 on the admin dashboard does not crash the page | chromium | 1280×720 | API 500 on the admin dashboard does not crash the page | As expected | ✅ | — |  |
| 71 | Functional | Error and empty states | API 500 on login shows a generic error | chromium | 1280×720 | API 500 on login shows a generic error | As expected | ✅ | — |  |
| 72 | Functional | Error and empty states | empty search shows an empty state | chromium | 1280×720 | empty search shows an empty state | As expected | ✅ | — |  |
| 73 | Accessibility | Accessibility | axe scan: Landing has no critical or serious violations | chromium | 1280×720 | axe scan: Landing has no critical or serious violations | Error: expect(received).toEqual(expected) // deep equality — - Expected  - 1 | ❌ | Medium | test-results/artifacts/quality-Accessibility-axe--88cb5-tical-or-serious-violations-chromium/test-failed-1.png |
| 74 | Accessibility | Accessibility | one h1: Landing | chromium | 1280×720 | one h1: Landing | As expected | ✅ | — |  |
| 75 | Accessibility | Accessibility | axe scan: Login has no critical or serious violations | chromium | 1280×720 | axe scan: Login has no critical or serious violations | Error: expect(received).toEqual(expected) // deep equality — - Expected  - 1 | ❌ | Medium | test-results/artifacts/quality-Accessibility-axe--10b75-tical-or-serious-violations-chromium/test-failed-1.png |
| 76 | Accessibility | Accessibility | one h1: Login | chromium | 1280×720 | one h1: Login | As expected | ✅ | — |  |
| 77 | Accessibility | Accessibility | axe scan: Admin dashboard (demo) has no critical or serious violations | chromium | 1280×720 | axe scan: Admin dashboard (demo) has no critical or serious violations | Error: expect(received).toEqual(expected) // deep equality — - Expected  - 1 | ❌ | Medium | test-results/artifacts/quality-Accessibility-axe--618d1-tical-or-serious-violations-chromium/test-failed-1.png |
| 78 | Accessibility | Accessibility | one h1: Admin dashboard (demo) | chromium | 1280×720 | one h1: Admin dashboard (demo) | Error: expect(locator).toHaveCount(expected) failed — Locator:  locator('h1') | ❌ | Medium | test-results/artifacts/quality-Accessibility-one-h1-Admin-dashboard-demo--chromium/test-failed-1.png |
| 79 | Accessibility | Accessibility | axe scan: Faculty dashboard (demo) has no critical or serious violations | chromium | 1280×720 | axe scan: Faculty dashboard (demo) has no critical or serious violations | Error: expect(received).toEqual(expected) // deep equality — - Expected  - 1 | ❌ | Medium | test-results/artifacts/quality-Accessibility-axe--b0feb-tical-or-serious-violations-chromium/test-failed-1.png |
| 80 | Accessibility | Accessibility | one h1: Faculty dashboard (demo) | chromium | 1280×720 | one h1: Faculty dashboard (demo) | Error: expect(locator).toHaveCount(expected) failed — Locator:  locator('h1') | ❌ | Medium | test-results/artifacts/quality-Accessibility-one-h1-Faculty-dashboard-demo--chromium/test-failed-1.png |
| 81 | Accessibility | Accessibility | axe scan: Student dashboard (demo) has no critical or serious violations | chromium | 1280×720 | axe scan: Student dashboard (demo) has no critical or serious violations | Error: expect(received).toEqual(expected) // deep equality — - Expected  - 1 | ❌ | Medium | test-results/artifacts/quality-Accessibility-axe--ecbd1-tical-or-serious-violations-chromium/test-failed-1.png |
| 82 | Accessibility | Accessibility | one h1: Student dashboard (demo) | chromium | 1280×720 | one h1: Student dashboard (demo) | Error: expect(locator).toHaveCount(expected) failed — Locator:  locator('h1') | ❌ | Medium | test-results/artifacts/quality-Accessibility-one-h1-Student-dashboard-demo--chromium/test-failed-1.png |
| 83 | Accessibility | Accessibility | keyboard: Tab moves through the landing page with a visible focus ring and no trap | chromium | 1280×720 | keyboard: Tab moves through the landing page with a visible focus ring and no trap | As expected | ✅ | — |  |
| 84 | Accessibility | Accessibility | keyboard: Enter on a demo button starts the demo | chromium | 1280×720 | keyboard: Enter on a demo button starts the demo | As expected | ✅ | — |  |
| 85 | Accessibility | Accessibility | keyboard: Space toggles password visibility | chromium | 1280×720 | keyboard: Space toggles password visibility | As expected | ✅ | — |  |
| 86 | Performance | Performance | metrics: Landing | chromium | 1280×720 | metrics: Landing | As expected | ✅ | — |  |
| 87 | Performance | Performance | metrics: Login | chromium | 1280×720 | metrics: Login | As expected | ✅ | — |  |
| 88 | Performance | Performance | metrics: Admin dashboard (demo) | chromium | 1280×720 | metrics: Admin dashboard (demo) | As expected | ✅ | — |  |
| 89 | Performance | Performance | metrics: Faculty dashboard (demo) | chromium | 1280×720 | metrics: Faculty dashboard (demo) | As expected | ✅ | — |  |
| 90 | Performance | Performance | metrics: Student dashboard (demo) | chromium | 1280×720 | metrics: Student dashboard (demo) | As expected | ✅ | — |  |
| 91 | SEO | SEO basics | public pages: title, description, viewport, favicon, lang, Open Graph | chromium | 1280×720 | public pages: title, description, viewport, favicon, lang, Open Graph | As expected | ✅ | — |  |
| 92 | SEO | SEO basics | SEO: Landing has title, meta description, viewport, favicon, lang and og:title | chromium | 1280×720 | SEO: Landing has title, meta description, viewport, favicon, lang and og:title | Error: expect(locator).toHaveCount(expected) failed — Locator:  locator('meta[name="description"]') | ❌ | Low | test-results/artifacts/quality-SEO-basics-SEO-Lan-9dd86-t-favicon-lang-and-og-title-chromium/test-failed-1.png |
| 93 | SEO | SEO basics | SEO: Login has title, meta description, viewport, favicon, lang and og:title | chromium | 1280×720 | SEO: Login has title, meta description, viewport, favicon, lang and og:title | Error: expect(locator).toHaveCount(expected) failed — Locator:  locator('meta[name="description"]') | ❌ | Low | test-results/artifacts/quality-SEO-basics-SEO-Log-f4d4a-t-favicon-lang-and-og-title-chromium/test-failed-1.png |
| 94 | SEO | SEO basics | SEO: landing and login have different titles | chromium | 1280×720 | SEO: landing and login have different titles | Error: expect(received).not.toBe(expected) // Object.is equality — Expected: not "ClassGlance" | ❌ | Low | test-results/artifacts/quality-SEO-basics-SEO-lan-c6e54-login-have-different-titles-chromium/test-failed-1.png |
| 95 | Security | Security basics | XSS: <script>alert(1)</script> typed into inputs is never executed | chromium | 1280×720 | XSS: <script>alert(1)</script> typed into inputs is never executed | As expected | ✅ | — |  |
| 96 | Cross-browser | Security basics | XSS: <script>alert(1)</script> typed into inputs is never executed | firefox | 1280×720 | XSS: <script>alert(1)</script> typed into inputs is never executed | As expected | ✅ | — |  |
| 97 | Cross-browser | Security basics | XSS: <script>alert(1)</script> typed into inputs is never executed | webkit | 1280×720 | XSS: <script>alert(1)</script> typed into inputs is never executed | As expected | ✅ | — |  |
| 98 | Security | Security basics | XSS: a section name with HTML is shown as text, not run (real admin, test DB) | chromium | 1280×720 | XSS: a section name with HTML is shown as text, not run (real admin, test DB) | As expected | ✅ | — |  |
| 99 | Security | Security basics | no API keys or secrets in the shipped JavaScript or the console | chromium | 1280×720 | no API keys or secrets in the shipped JavaScript or the console | As expected | ✅ | — |  |
| 100 | Security | Security basics | .env files are git-ignored and no secret files are tracked | chromium | 1280×720 | .env files are git-ignored and no secret files are tracked | As expected | ✅ | — |  |
| 101 | Security | Security basics | backend answers the API from the browser origin only with a valid token | chromium | 1280×720 | backend answers the API from the browser origin only with a valid token | As expected | ✅ | — |  |
| 102 | Responsiveness | Landing | Landing @ 320: no sideways scroll, readable, tappable | chromium | 320 | Landing @ 320: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/landing-320.png |
| 103 | Responsiveness | Landing | Landing @ 390: no sideways scroll, readable, tappable | chromium | 390 | Landing @ 390: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/landing-390.png |
| 104 | Responsiveness | Landing | Landing @ 428: no sideways scroll, readable, tappable | chromium | 428 | Landing @ 428: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/landing-428.png |
| 105 | Responsiveness | Landing | Landing @ 768: no sideways scroll, readable, tappable | chromium | 768 | Landing @ 768: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/landing-768.png |
| 106 | Responsiveness | Landing | Landing @ 1366: no sideways scroll, readable, tappable | chromium | 1366 | Landing @ 1366: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/landing-1366.png |
| 107 | Responsiveness | Landing | Landing @ 1920: no sideways scroll, readable, tappable | chromium | 1920 | Landing @ 1920: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/landing-1920.png |
| 108 | Responsiveness | Landing | Landing @ 568x320 (phone landscape): no sideways scroll, readable, tappable | chromium | 568x320 (phone landscape) | Landing @ 568x320 (phone landscape): no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/landing-568x320_phone_landscape_.png |
| 109 | Responsiveness | Landing | Landing @ 844x390 (phone landscape): no sideways scroll, readable, tappable | chromium | 844x390 (phone landscape) | Landing @ 844x390 (phone landscape): no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/landing-844x390_phone_landscape_.png |
| 110 | Responsiveness | Landing | Landing @ 1024x768 (tablet landscape): no sideways scroll, readable, tappable | chromium | 1024x768 (tablet landscape) | Landing @ 1024x768 (tablet landscape): no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/landing-1024x768_tablet_landscape_.png |
| 111 | Responsiveness | Login | Login @ 320: no sideways scroll, readable, tappable | chromium | 320 | Login @ 320: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/login-320.png |
| 112 | Responsiveness | Login | Login @ 390: no sideways scroll, readable, tappable | chromium | 390 | Login @ 390: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/login-390.png |
| 113 | Responsiveness | Login | Login @ 428: no sideways scroll, readable, tappable | chromium | 428 | Login @ 428: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/login-428.png |
| 114 | Responsiveness | Login | Login @ 768: no sideways scroll, readable, tappable | chromium | 768 | Login @ 768: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/login-768.png |
| 115 | Responsiveness | Login | Login @ 1366: no sideways scroll, readable, tappable | chromium | 1366 | Login @ 1366: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/login-1366.png |
| 116 | Responsiveness | Login | Login @ 1920: no sideways scroll, readable, tappable | chromium | 1920 | Login @ 1920: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/login-1920.png |
| 117 | Responsiveness | Login | Login @ 568x320 (phone landscape): no sideways scroll, readable, tappable | chromium | 568x320 (phone landscape) | Login @ 568x320 (phone landscape): no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/login-568x320_phone_landscape_.png |
| 118 | Responsiveness | Login | Login @ 844x390 (phone landscape): no sideways scroll, readable, tappable | chromium | 844x390 (phone landscape) | Login @ 844x390 (phone landscape): no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/login-844x390_phone_landscape_.png |
| 119 | Responsiveness | Login | Login @ 1024x768 (tablet landscape): no sideways scroll, readable, tappable | chromium | 1024x768 (tablet landscape) | Login @ 1024x768 (tablet landscape): no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/login-1024x768_tablet_landscape_.png |
| 120 | Responsiveness | Admin dashboard (demo) | Admin dashboard (demo) @ 320: no sideways scroll, readable, tappable | chromium | 320 | Admin dashboard (demo) @ 320: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/admin-320.png |
| 121 | Responsiveness | Admin dashboard (demo) | Admin dashboard (demo) @ 390: no sideways scroll, readable, tappable | chromium | 390 | Admin dashboard (demo) @ 390: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/admin-390.png |
| 122 | Responsiveness | Admin dashboard (demo) | Admin dashboard (demo) @ 428: no sideways scroll, readable, tappable | chromium | 428 | Admin dashboard (demo) @ 428: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/admin-428.png |
| 123 | Responsiveness | Admin dashboard (demo) | Admin dashboard (demo) @ 768: no sideways scroll, readable, tappable | chromium | 768 | Admin dashboard (demo) @ 768: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/admin-768.png |
| 124 | Responsiveness | Admin dashboard (demo) | Admin dashboard (demo) @ 1366: no sideways scroll, readable, tappable | chromium | 1366 | Admin dashboard (demo) @ 1366: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/admin-1366.png |
| 125 | Responsiveness | Admin dashboard (demo) | Admin dashboard (demo) @ 1920: no sideways scroll, readable, tappable | chromium | 1920 | Admin dashboard (demo) @ 1920: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/admin-1920.png |
| 126 | Responsiveness | Admin dashboard (demo) | Admin dashboard (demo) @ 568x320 (phone landscape): no sideways scroll, readable, tappable | chromium | 568x320 (phone landscape) | Admin dashboard (demo) @ 568x320 (phone landscape): no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/admin-568x320_phone_landscape_.png |
| 127 | Responsiveness | Admin dashboard (demo) | Admin dashboard (demo) @ 844x390 (phone landscape): no sideways scroll, readable, tappable | chromium | 844x390 (phone landscape) | Admin dashboard (demo) @ 844x390 (phone landscape): no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/admin-844x390_phone_landscape_.png |
| 128 | Responsiveness | Admin dashboard (demo) | Admin dashboard (demo) @ 1024x768 (tablet landscape): no sideways scroll, readable, tappable | chromium | 1024x768 (tablet landscape) | Admin dashboard (demo) @ 1024x768 (tablet landscape): no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/admin-1024x768_tablet_landscape_.png |
| 129 | Responsiveness | Faculty dashboard (demo) | Faculty dashboard (demo) @ 320: no sideways scroll, readable, tappable | chromium | 320 | Faculty dashboard (demo) @ 320: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/faculty-320.png |
| 130 | Responsiveness | Faculty dashboard (demo) | Faculty dashboard (demo) @ 390: no sideways scroll, readable, tappable | chromium | 390 | Faculty dashboard (demo) @ 390: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/faculty-390.png |
| 131 | Responsiveness | Faculty dashboard (demo) | Faculty dashboard (demo) @ 428: no sideways scroll, readable, tappable | chromium | 428 | Faculty dashboard (demo) @ 428: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/faculty-428.png |
| 132 | Responsiveness | Faculty dashboard (demo) | Faculty dashboard (demo) @ 768: no sideways scroll, readable, tappable | chromium | 768 | Faculty dashboard (demo) @ 768: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/faculty-768.png |
| 133 | Responsiveness | Faculty dashboard (demo) | Faculty dashboard (demo) @ 1366: no sideways scroll, readable, tappable | chromium | 1366 | Faculty dashboard (demo) @ 1366: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/faculty-1366.png |
| 134 | Responsiveness | Faculty dashboard (demo) | Faculty dashboard (demo) @ 1920: no sideways scroll, readable, tappable | chromium | 1920 | Faculty dashboard (demo) @ 1920: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/faculty-1920.png |
| 135 | Responsiveness | Faculty dashboard (demo) | Faculty dashboard (demo) @ 568x320 (phone landscape): no sideways scroll, readable, tappable | chromium | 568x320 (phone landscape) | Faculty dashboard (demo) @ 568x320 (phone landscape): no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/faculty-568x320_phone_landscape_.png |
| 136 | Responsiveness | Faculty dashboard (demo) | Faculty dashboard (demo) @ 844x390 (phone landscape): no sideways scroll, readable, tappable | chromium | 844x390 (phone landscape) | Faculty dashboard (demo) @ 844x390 (phone landscape): no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/faculty-844x390_phone_landscape_.png |
| 137 | Responsiveness | Faculty dashboard (demo) | Faculty dashboard (demo) @ 1024x768 (tablet landscape): no sideways scroll, readable, tappable | chromium | 1024x768 (tablet landscape) | Faculty dashboard (demo) @ 1024x768 (tablet landscape): no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/faculty-1024x768_tablet_landscape_.png |
| 138 | Responsiveness | Student dashboard (demo) | Student dashboard (demo) @ 320: no sideways scroll, readable, tappable | chromium | 320 | Student dashboard (demo) @ 320: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/student-320.png |
| 139 | Responsiveness | Student dashboard (demo) | Student dashboard (demo) @ 390: no sideways scroll, readable, tappable | chromium | 390 | Student dashboard (demo) @ 390: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/student-390.png |
| 140 | Responsiveness | Student dashboard (demo) | Student dashboard (demo) @ 428: no sideways scroll, readable, tappable | chromium | 428 | Student dashboard (demo) @ 428: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/student-428.png |
| 141 | Responsiveness | Student dashboard (demo) | Student dashboard (demo) @ 768: no sideways scroll, readable, tappable | chromium | 768 | Student dashboard (demo) @ 768: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/student-768.png |
| 142 | Responsiveness | Student dashboard (demo) | Student dashboard (demo) @ 1366: no sideways scroll, readable, tappable | chromium | 1366 | Student dashboard (demo) @ 1366: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/student-1366.png |
| 143 | Responsiveness | Student dashboard (demo) | Student dashboard (demo) @ 1920: no sideways scroll, readable, tappable | chromium | 1920 | Student dashboard (demo) @ 1920: no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/student-1920.png |
| 144 | Responsiveness | Student dashboard (demo) | Student dashboard (demo) @ 568x320 (phone landscape): no sideways scroll, readable, tappable | chromium | 568x320 (phone landscape) | Student dashboard (demo) @ 568x320 (phone landscape): no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/student-568x320_phone_landscape_.png |
| 145 | Responsiveness | Student dashboard (demo) | Student dashboard (demo) @ 844x390 (phone landscape): no sideways scroll, readable, tappable | chromium | 844x390 (phone landscape) | Student dashboard (demo) @ 844x390 (phone landscape): no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/student-844x390_phone_landscape_.png |
| 146 | Responsiveness | Student dashboard (demo) | Student dashboard (demo) @ 1024x768 (tablet landscape): no sideways scroll, readable, tappable | chromium | 1024x768 (tablet landscape) | Student dashboard (demo) @ 1024x768 (tablet landscape): no sideways scroll, readable, tappable | As expected | ✅ | — | test-results/screenshots/student-1024x768_tablet_landscape_.png |
| 147 | Responsiveness | landing | landing @ 390: section links are reachable on mobile (menu or visible links) | chromium | 390 | landing @ 390: section links are reachable on mobile (menu or visible links) | Error: mobile visitors need a way to reach How it works / Roles / Features — expect(received).toEqual(expected) // deep equality | ❌ | Medium | test-results/artifacts/responsive-landing-390-sec-c0cd6-bile-menu-or-visible-links--chromium/test-failed-1.png |
| 148 | Functional | @core app boots | app boots: landing renders and backend answers | chromium | 1280×720 | app boots: landing renders and backend answers | As expected | ✅ | — |  |
| 149 | Cross-browser | @core app boots | app boots: landing renders and backend answers | firefox | 1280×720 | app boots: landing renders and backend answers | As expected | ✅ | — |  |
| 150 | Cross-browser | @core app boots | app boots: landing renders and backend answers | webkit | 1280×720 | app boots: landing renders and backend answers | As expected | ✅ | — |  |

**Table 3: Responsiveness matrix**

| Page | 320 | 390 | 428 | 768 | 1366 | 1920 | Issues |
|---|---|---|---|---|---|---|---|
| Landing | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | tap targets < 44px on mobile (e.g. a「Sign in」, button「Admin view all」, button「Faculty live class」); text < 12px (e.g. span「view all」 11px, span「live class」 11px) |
| Login | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | tap targets < 44px on mobile (e.g. button「Show password」, button「Forgot Password?」, button「Admin view all」); text < 12px (e.g. span「Username *」 11.25px, span「Password *」 11.25px) |
| Admin dashboard (demo) | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | tap targets < 44px on mobile (e.g. button「D」, button「Exit Demo」, button「Admin」); text < 12px (e.g. span「Section」 11.25px, span「Face Status」 11.25px) |
| Faculty dashboard (demo) | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | tap targets < 44px on mobile (e.g. button「D」, button「Exit Demo」, button「Admin」); text < 12px (e.g. span「Select Section」 11.25px, span「Subject / Course」 11.25px) |
| Student dashboard (demo) | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | ⚠️ | tap targets < 44px on mobile (e.g. button「A」, button「Exit Demo」, button「Admin」); text < 12px (e.g. span「Status」 11.25px, span「Start Date」 11.25px) |

**Table 4: Bugs (sorted by severity)**

| # | Severity | Page | Bug | Steps to reproduce | File:line | Browsers |
|---|---|---|---|---|---|---|
| 1 | High ✅ fixed | Every dashboard (demo) | Exit Demo opens the Sign In page instead of the home page | Open the demo as Admin, switch to Faculty, then Student, then click Exit Demo. You land on `/login` instead of `/` | `frontend/src/components/layout/Navbar.jsx:51` (`handleLogout`: `logoutAll()` makes PrivateRoute send you to `/login` before `navigate('/')` runs) | chromium, firefox, webkit |
| 2 | Medium ✅ fixed | Landing | On phones (below 900px wide), the Roles and Features links are hidden and there is no menu button | Open `/` at 390×844 and look for Roles or Features in the top bar | `frontend/src/pages/Landing.jsx:178` (`display: { xs: 'none', md: 'flex' }`) | chromium |
| 3 | Medium ✅ fixed | Admin, Faculty and Student dashboards | No `<h1>` heading on the page | Open any dashboard and count the `h1` elements: there are 0 | `frontend/src/components/layout/PageHeader.jsx:17` (the title uses a `variant="h2"` heading) | chromium |
| 4 | Medium ✅ fixed | All pages | Some text is too low-contrast (fails the WCAG AA color-contrast check) | Run an axe scan (see Table 6) | Theme colors for chips, captions and table text | chromium |
| 5 | Medium ✅ fixed | Every dashboard | The dropdowns (Select) have no accessible name, and on the Student dashboard the progress bar has none either | Run an axe scan, rules `aria-input-field-name` and `aria-progressbar-name` | The `Select` and `LinearProgress` components in the 3 dashboard pages | chromium |
| 6 | Low ✅ fixed | Landing, Login | No meta description or Open Graph tags, and both pages have the same title | Open the page source | `frontend/index.html` | chromium |
| 7 | Low ✅ fixed | Login → Forgot password | An invalid email ("not-an-email") is still sent to the server. The server answers safely with its generic message, but the form doesn't check the email first | Forgot Password?, enter username "admin" and email "not-an-email", then click Send | `frontend/src/pages/Login.jsx:108` | chromium |
| 8 | Low | All (mobile) | Some tap targets are smaller than 44px and some labels are 11px | See Table 3 | MUI small buttons and labels | chromium |

Side effect of fix 3: on the Admin dashboard, the stat numbers are `<h3>` and now come right after the `<h1>`, so axe reports `heading-order` (moderate). Faculty and Student already had this.

Not bugs: the first login as the real admin forces a password change, which is correct. In the test setup this step is skipped by `tests/e2e/start-backend.mjs`. The 401 console errors in Table 7 come from the wrong-password test, which expects them.
Flaky: `[webkit] demo button opens the Student dashboard` failed once and passed on retry. The free demo login is slow when it first starts.

**Table 5: Performance**

| Page | Load Time | FCP | LCP | Size | Requests | Status |
|---|---|---|---|---|---|---|
| Landing | 0.31 s | 0.39 s | 0.89 s | 174 KB | 8 | ✅ |
| Login | 0.25 s | 0.49 s | 0.49 s | 165 KB | 4 | ✅ |
| Admin dashboard (demo) | 0.24 s | 0.32 s | 0.96 s | 217 KB | 13 | ✅ |
| Faculty dashboard (demo) | 0.25 s | 0.32 s | n/a | 223 KB | 10 | ✅ |
| Student dashboard (demo) | 0.27 s | 0.35 s | 0.98 s | 182 KB | 10 | ✅ |

**Table 6: Accessibility**

| Page | Rule | Impact | Elements | How to Fix |
|---|---|---|---|---|
| Admin dashboard (demo) | aria-input-field-name | serious | 2 (e.g. `.css-ly1ahj > .MuiSelect-root.css-1hk8vvq.MuiInputBase-root > .MuiSelect-select.MuiSelect-outlined.css-123qgbl \| .css-i`) | ARIA input fields must have an accessible name |
| Admin dashboard (demo) | color-contrast | serious | 5 (e.g. `.MuiTableRow-hover:nth-child(1) > .css-om86yi:nth-child(4) > .MuiChip-filled.MuiChip-colorSuccess.MuiChip-filledSuccess `) | Elements must meet minimum color contrast ratio thresholds |
| Faculty dashboard (demo) | aria-input-field-name | serious | 3 (e.g. `.css-17qa0m8 > .MuiSelect-root.css-1hk8vvq.MuiInputBase-root > .MuiSelect-select.MuiSelect-outlined.css-123qgbl \| .css-`) | ARIA input fields must have an accessible name |
| Landing | color-contrast | serious | 6 (e.g. `.css-3784ip > .css-1t2oboe \| .css-1x2ptdn > .css-1t2oboe \| .css-s57x31`) | Elements must meet minimum color contrast ratio thresholds |
| Login | color-contrast | serious | 2 (e.g. `.css-hhyvyd > .css-femvuc.MuiBox-root \| .css-16tz2nr > .css-femvuc.MuiBox-root`) | Elements must meet minimum color contrast ratio thresholds |
| Student dashboard (demo) | aria-input-field-name | serious | 1 (e.g. `.MuiSelect-select`) | ARIA input fields must have an accessible name |
| Student dashboard (demo) | aria-progressbar-name | serious | 1 (e.g. `.MuiLinearProgress-root`) | ARIA progressbar nodes must have an accessible name |
| Student dashboard (demo) | color-contrast | serious | 36 (e.g. `.css-nrn46d \| .MuiTableRow-hover.css-31g0c9:nth-child(1) > .css-jky2wj.MuiTableCell-sizeSmall \| .MuiTableRow-hover.css`) | Elements must meet minimum color contrast ratio thresholds |
| Admin dashboard (demo) | landmark-one-main | moderate | 1 (e.g. `html`) | Document should have one main landmark |
| Admin dashboard (demo) | page-has-heading-one | moderate | 1 (e.g. `html`) | Page should contain a level-one heading |
| Admin dashboard (demo) | region | moderate | 29 (e.g. `.css-1kg8bgl \| .css-1t0nwyw \| .css-1ocft7x`) | All page content should be contained by landmarks |
| Faculty dashboard (demo) | heading-order | moderate | 1 (e.g. `h5`) | Heading levels should only increase by one |
| Faculty dashboard (demo) | landmark-one-main | moderate | 1 (e.g. `html`) | Document should have one main landmark |
| Faculty dashboard (demo) | page-has-heading-one | moderate | 1 (e.g. `html`) | Page should contain a level-one heading |
| Faculty dashboard (demo) | region | moderate | 18 (e.g. `.css-1kg8bgl \| .css-df3l49 \| .css-1prn60d.MuiCard-root.MuiPaper-rounded:nth-child(1)`) | All page content should be contained by landmarks |
| Faculty dashboard (demo) | region | moderate | 20 (e.g. `.css-1kg8bgl \| .css-df3l49 \| .css-1prn60d.MuiCard-root.MuiPaper-rounded:nth-child(1)`) | All page content should be contained by landmarks |
| Landing | heading-order | moderate | 3 (e.g. `.css-ealg0y:nth-child(1) > .css-14yuy6p \| .css-1k8kase.MuiPaper-elevation1.MuiPaper-root:nth-child(1) > .css-1bkbs0s \|`) | Heading levels should only increase by one |
| Landing | landmark-one-main | moderate | 1 (e.g. `html`) | Document should have one main landmark |
| Landing | region | moderate | 38 (e.g. `.css-1j3cxpj \| h1 \| .css-q0lx7y`) | All page content should be contained by landmarks |
| Login | heading-order | moderate | 1 (e.g. `h3`) | Heading levels should only increase by one |
| Login | landmark-one-main | moderate | 1 (e.g. `html`) | Document should have one main landmark |
| Login | region | moderate | 10 (e.g. `.css-1xvk387 \| .css-0 \| .css-cfryva`) | All page content should be contained by landmarks |
| Student dashboard (demo) | heading-order | moderate | 1 (e.g. `.css-whphi4.MuiPaper-rounded.MuiPaper-elevation1:nth-child(2) > .css-1kt3wd1.MuiBox-root > h6`) | Heading levels should only increase by one |
| Student dashboard (demo) | landmark-one-main | moderate | 1 (e.g. `html`) | Document should have one main landmark |
| Student dashboard (demo) | page-has-heading-one | moderate | 1 (e.g. `html`) | Page should contain a level-one heading |
| Student dashboard (demo) | region | moderate | 13 (e.g. `.css-0.MuiBox-root:nth-child(1) \| .css-1t0nwyw \| .css-whphi4.MuiPaper-rounded.MuiPaper-elevation1:nth-child(2)`) | All page content should be contained by landmarks |
| Faculty dashboard (demo) | aria-allowed-role | minor | 1 (e.g. `.MuiButton-outlinedSizeLarge`) | ARIA role should be appropriate for the element |
| Admin dashboard (demo) | one-h1 (manual check) | moderate | 0 h1 elements | Give each page exactly one <h1> |
| Admin dashboard (demo) | input-label (manual check) | serious | 3 inputs | Add a <label> or aria-label |
| Faculty dashboard (demo) | one-h1 (manual check) | moderate | 0 h1 elements | Give each page exactly one <h1> |
| Faculty dashboard (demo) | input-label (manual check) | serious | 3 inputs | Add a <label> or aria-label |
| Student dashboard (demo) | one-h1 (manual check) | moderate | 0 h1 elements | Give each page exactly one <h1> |
| Student dashboard (demo) | input-label (manual check) | serious | 2 inputs | Add a <label> or aria-label |

**Table 7: Console and network errors**

| Page | Type | Message | Browser |
|---|---|---|---|
| Login | console.error | Failed to load resource: the server responded with a status of 401 (Unauthorized) | chromium |
| Login | console.error | Login failed AxiosError: Request failed with status code 401     at O1 (http://localhost:4180/assets/index-DI8nnGgu.js:48:1087)     at XMLHttpRequest.O (http://localhost:4180/assets/index-DI8nnGgu.js: | chromium |
| Login | console.error | Login failed Error | firefox |
| Login | console.error | Failed to load resource: the server responded with a status of 401 (Unauthorized) | webkit |
| Login | console.error | Login failed AxiosError: Request failed with status code 401 | webkit |


**Table 8: Files created/changed (for you to push manually)**

| File | Status | Purpose |
|---|---|---|
| `frontend/src/components/layout/Navbar.jsx` | changed (app fix) | Bug 1: Exit Demo goes to the home page |
| `frontend/src/pages/Landing.jsx` | changed (app fix) | Bug 2: mobile menu. #4: badge colors. #6: page title |
| `frontend/src/pages/Login.jsx` | changed (app fix) | #7: email format check. #4: badge color. #6: page title |
| `frontend/src/pages/AdminDashboard.jsx` | changed (app fix) | #5: dropdown labels. #6: page title |
| `frontend/src/pages/FacultyDashboard.jsx` | changed (app fix) | #5: dropdown labels. #6: page title |
| `frontend/src/pages/StudentDashboard.jsx` | changed (app fix) | #5: dropdown label and progress bar name. #6: page title |
| `frontend/src/hooks/usePageTitle.js` | new (app fix) | #6: a title for each page |
| `frontend/index.html` | changed (app fix) | #6: meta description and Open Graph tags |
| `frontend/src/styles/theme.js` | changed (by the other tool) | #4: higher-contrast theme colors |
| `frontend/src/components/layout/PageHeader.jsx` | changed (app fix) | Bug 3: dashboard title is an `<h1>` |
| `.gitignore` | changed | Ignore Playwright output (`test-results/`, `playwright-report/`, `blob-report/`, `tests/e2e/.qa-data/`) |
| `package.json` | new | Root QA scripts: `test:e2e`, `test:e2e:report` |
| `package-lock.json` | new | Lock file for Playwright and axe-core |
| `playwright.config.ts` | new | Browsers, reporters and local test servers. `QA_REUSE=1` reuses servers you've already started |
| `tests/e2e/start-backend.mjs` | new | Starts a fresh local backend with QA data |
| `tests/e2e/start-frontend.mjs` | new | Builds the frontend and serves it for the tests |
| `tests/e2e/helpers.ts` | new | Shared test helpers |
| `tests/e2e/smoke.spec.ts` | new | Smoke test |
| `tests/e2e/inventory.spec.ts` | new | Lists each page's links, buttons and inputs |
| `tests/e2e/functional.spec.ts` | new | Functional, demo, add/edit/delete and error-state tests |
| `tests/e2e/responsive.spec.ts` | new | 9 viewports × 5 pages, plus the mobile menu check |
| `tests/e2e/quality.spec.ts` | new | Accessibility (with a wait before the axe scan, and axe's explanations recorded), performance, SEO and security tests |
| `tests/e2e/make-report.mjs` | new | Builds the report tables from the test results |
| `TEST_REPORT.md` | new | This report |

`.env`, `backend/.env` and `frontend/.env` are all ignored by git, and no files with secrets are tracked. Nothing was committed or pushed.
