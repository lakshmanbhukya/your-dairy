# My Diary

A personal, single-owner diary with private sign-in, rich-text autosave, a customizable writing background, and JSON export.

## Run locally

Use Node.js 22 or newer, npm, and Docker. From the repository root:

```sh
npm ci
npx supabase start
```

Copy `.env.example` to `.env.local` and set the Supabase API URL and publishable key printed by the local CLI. In local Supabase Studio, create a confirmed email/password user for yourself. Run `npm run dev`, then open [localhost:3000](http://localhost:3000) and sign in. The local configuration disables public signup and anonymous sign-in. If Docker is unavailable, use a separate development Supabase project with the checked-in migrations and the same Auth settings.

The writing toolbar shows save status. Use Ctrl/Cmd+S to save immediately, Ctrl/Cmd+Shift+F to toggle focus mode, and Escape to restore the panels. If a save fails or another session changed the entry, the editor can download the unsaved draft. Settings offers a private wallpaper upload, a separate wallpaper download, and a versioned JSON export.

## Verification

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Playwright uses a loopback fixture by default. Set `DIARY_E2E_SETUP=1` for a separate run that checks the setup screen. Set `PLAYWRIGHT_CHANNEL=msedge` to use an existing Microsoft Edge installation. To exercise real database and Storage policies, create two confirmed fictional users in the **local** Supabase instance. Set `SUPABASE_TEST_URL`, `SUPABASE_TEST_PUBLISHABLE_KEY`, `SUPABASE_TEST_OWNER_EMAIL`, `SUPABASE_TEST_OWNER_PASSWORD`, `SUPABASE_TEST_OTHER_EMAIL`, and `SUPABASE_TEST_OTHER_PASSWORD` in your shell, then run:

```sh
node --test --test-isolation=none supabase/tests/access.integration.mjs
```

For the browser smoke test against local Supabase, also set `SUPABASE_TEST_EMAIL` and `SUPABASE_TEST_PASSWORD` to a disposable test account before running `npm run test:e2e`. The browser test writes fictional entries and changes that account's wallpaper.

## Deploy after review

Use a private repository, a dedicated Supabase project, and the Vercel Next.js preset. Configure the two public environment variables, disable public signup and anonymous sign-in, and create the owner account manually. Apply the reviewed migrations to the intended project, set the Auth Site URL and exact redirect allowlist, and smoke-test login, autosave after reload, wallpaper, focus mode, and export with fictional entries. The MVP uses Supabase access controls for privacy. Supabase and infrastructure operators with privileged access can read stored data.
