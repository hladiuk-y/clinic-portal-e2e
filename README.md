# Clinic Portal E2E (Playwright + TypeScript)

An example end-to-end test suite for a clinic admin web app: appointments calendar, patients, reminders, user management, clinic settings and an embeddable website widget. Product names, URLs, people and data are replaced with placeholders (`app.example.com`, fictional patients and staff).

Test titles start with checklist IDs (`LG-xxx`, `AP-xxx`, `PT-xxx`, …), so every automated check maps to a row of the manual test checklist. `CHECKLIST.md` shows which items are automated fully, partly or not at all, and why.

## What it shows
- **Page Object Model**: selectors live in `src/pages/`, tests read as scenarios.
- **Login once**: `tests/auth.setup.ts` signs in and saves the session to `.auth/`; logged-in tests reuse it.
- **Projects**: no-auth smoke tests, logged-in Admin tests, and the widget in Chromium, Firefox, WebKit and an iPhone viewport.
- **Safe test data**: lifecycle tests create their own patients, users, reminders and templates with fictional `555-01xx` phones and `@example.com` emails, and clean them up in `afterAll`. Shared settings are never saved.
- **Known bugs as tests**: checks for open defects stay red until the fix lands; where requirements are unclear the test records today's behaviour as an annotation.
- **Ant Design UI**: helpers for Select dropdowns, date pickers and form errors.

## Setup
```bash
npm install
npx playwright install chromium
npx playwright install firefox webkit   # optional, for the cross-browser widget tests
cp .env.example .env                    # fill BASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD
```

## Run
```bash
npm run test:smoke     # login page, no credentials needed
npm test               # everything; logged-in tests are skipped until .env has credentials
npm run test:headed    # watch the browser
npm run report         # open the HTML report
npx playwright test -g PT-003            # one checklist item
npx playwright test tests/auth/patients.spec.ts   # one area
```

## Structure
```
src/pages/       page objects
src/fixtures/    env and test data helpers
tests/smoke/     tests without login (login page, widget)
tests/auth/      tests that run as a logged-in Admin
tests/auth.setup.ts
CHECKLIST.md     checklist coverage
```

## Notes
- `.env` and `.auth/` are git-ignored: never commit credentials or saved sessions.
- Workers are set to 1: tests share one environment and some blocks run in order (`describe.serial`).
- Calls, SMS / email delivery and the widget's bot-protection check stay manual on purpose; the tests cover everything visible before them.
