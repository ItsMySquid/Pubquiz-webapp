# Project verification

- Node.js 22.5 or newer is required for `node:sqlite`.
- Install dependencies with `npm ci`, `npm --prefix server ci`, and `npm --prefix client ci`.
- Install the test browser with `npx playwright install chromium`.
- Run `npm test` at the repository root for server regression tests and Playwright browser tests.
- Run `npm --prefix client run build` to verify the production client build.
- Server tests must set `DATA_DIR` to a newly created temporary directory before importing `server/db.js`. Never run tests against the real database.
- `npm run setup` installs all three lockfiles and builds the client; the build includes `vue-tsc --noEmit`.
- Playwright starts its own temporary API on port 3009 and Vite on port 5178. Do not reuse a real server for tests.
- Set `CAPTURE_SCREENS=1` for browser tests to refresh `docs/screenshots/`; otherwise screenshots stay under ignored `test-results/`.
- Server tests must use `NODE_ENV=test` to skip `.env`; relative application `DATA_DIR` paths resolve from the repository root.
- Do not stage the pre-existing untracked `docs/devin_opdracht_platform_v1.md` without the user's permission.
