# Project verification

- Node.js 22.5 or newer is required for `node:sqlite`.
- Install dependencies with `npm ci`, `npm --prefix server ci`, and `npm --prefix client ci`.
- Install the test browser with `npx playwright install chromium`.
- Run `npm test` at the repository root for server regression tests and Playwright browser tests.
- Run `npm --prefix client run build` to verify the production client build.
- Server tests must set `DATA_DIR` to a newly created temporary directory before importing `server/db.js`. Never run tests against the real database.
- Do not stage the pre-existing untracked `docs/devin_opdracht_platform_v1.md` without the user's permission.
