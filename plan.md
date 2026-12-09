# My Diary implementation plan

## Product direction

Build a quiet, private notebook that opens quickly, protects drafts through save failures, and lets people take their writing with them. Keep verified signup open in development. The first production release will be available only to people the owner invites through Clerk. Opening production signup to everyone requires a separate decision. [Clerk access modes](https://clerk.com/docs/guides/secure/restricting-access)

Each phase passes when its browser checks and acceptance criteria pass. Record the commands, results, browser, viewport, and relevant screenshots using fictional accounts and entries. The sidebar and editor work can run alongside the authentication and data work in an isolated workspace. Integrate the work in Phase 4.

## Phase 1 · Finish the authentication experience

The Clerk screens, email-code verification, password recovery, eight-character minimum, and disposable-domain rejection are implemented and verified. Edge checks also cover mobile keyboard focus, incorrect codes and resend, sign-out navigation, and access after session expiry. The owner confirmed Google sign-in reached the private empty diary in development. A second Google sign-in after signing out remains to be checked.

- Confirm Google sign-in lands on `/entries` in development. Repeat with the same account after signing out to verify returning sign-in.
- Keep **Forgot password?** easy to find at the password step. On mobile, check keyboard focus, visible input errors, expired or incorrect codes, and the resend path. Keep the managed Clerk components.
- Check that sign-out followed by browser Back, refresh, or a direct private URL leads to `/login` without exposing the earlier screen. Repeat with a session that expires while a tab is open. Keep the temporary empty diary until Phase 2 connects storage.

**Pass when** Google completes the round trip, email/password signup and recovery still pass, and signed-out or unverified visitors cannot open the diary.

## Phase 2 · Connect private diary data

Implemented and verified against an isolated local Supabase stack using two Clerk development accounts. The hosted cutover awaits separate approval and backup verification. The [Phase 2 verification record](context.md#phase-2-verification) lists the checks and results.

- Use Supabase’s native Clerk integration. Pass the signed-in user’s Clerk session token through the user-scoped Supabase client with the publishable key. Check the session in private pages, server actions, and API handlers. Keep private responses non-cacheable. [Supabase Clerk integration](https://supabase.com/docs/guides/auth/third-party/clerk)
- Add a forward migration that converts diary ownership columns from UUID to text, removes the legacy Supabase Auth foreign keys and defaults, and preserves existing owner values, entry IDs, revisions, dates, and wallpaper paths. Scope row and Storage policies to the configured Clerk issuer and verified subject. Keep the existing private wallpaper flow and the under-2-MB limit.
- Give every new Clerk account an empty diary. Keep legacy entries and wallpapers under their existing owners, including when a Clerk account uses the same email address. Record a backup and compare legacy row and object counts before and after any approved hosted cutover.
- Keep the versioned JSON export and separate wallpaper download. Test that an export spanning more than one page of results parses and contains every expected entry, with its date and rich-text content. Exclude credentials and signed URLs from the export.

**Pass when** two real Clerk development sessions, a signed-out visitor, and a legacy Supabase session exercise the app and direct database and Storage access. Only the owner can read, change, or export their data. The same-email legacy case stays isolated, and the migration preserves the legacy records.

## Phase 3 · Improve the writing experience

Implemented and verified in Edge on desktop and mobile. The [Phase 3 verification record](context.md#phase-3-verification) lists the browser checks, local wallpaper test, and screenshots.

- Use one month-grouped sidebar for entries, search, pagination, Settings, and sign-out. Reuse it in the mobile drawer. Group by the entry’s diary date and keep the selected entry visible during navigation.
- Give the empty diary one clear **New entry** action. Create one entry per request, open it with focus on the title, and keep the writing area readable on desktop and mobile.
- Build the original ruled ivory notebook with Lora typography, a readable writing width, and the existing wallpaper controls. Group formatting controls and add paragraph and heading styles, strikethrough, dividers, and clear formatting using the existing Tiptap schema. Keep word count visible and place **Delete** in the entry menu with explicit confirmation.
- Route **Save now** and Ctrl/Cmd+S through the existing revision-checked autosave. Make **Retry** and **Download draft** visible after a failed save. In a two-tab conflict, keep the current draft available for download before reloading the saved version. Keep unsaved drafts in memory during the beta.
- Preserve the selected entry, draft, and scroll position in focus mode. Let the writer restore navigation with the button, shortcut, or Escape.

**Pass when** the first-entry flow works on desktop and mobile, formatting survives reload, the layout stays usable with long entries and wallpaper, and a failed save or revision conflict preserves the writer’s draft. Capture the normal and focused layouts.

## Phase 4 · Prepare the invite-only production release

The production-build browser suite and two-account access checks passed locally. The [Phase 4 verification record](context.md#phase-4-verification) has the results, and the [release runbook](README.md#invite-only-production-release) covers deployment and recovery. Hosted cutover and invitation checks await separate release approval.

- Replace the legacy Supabase browser fixture with Clerk sessions against isolated data. Verify that switching entries, opening Settings, or signing out first saves pending edits. If the save fails, keep the writer on the entry with recovery actions available.
- Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`, the Clerk smoke checks, and the Supabase access integration test. Use the production build to test sign-in, writing, reload, wallpaper, export, and sign-out on desktop and mobile. Include interrupted saves, two-tab conflicts, and an export that opens successfully.
- Update `.env.example`, the README, and the decision log. Document the Vercel custom domain, separate production Clerk keys and Supabase integration, Google OAuth credentials and redirect, backup verification, and rollback steps. Keep diary content, credentials, and signed URLs out of logs.
- After separate release approval, enable Clerk’s **Invite-only** mode in production and send test invitations from the dashboard. Verify that an invited user can join and that an uninvited user cannot join through either direct signup or Google. Open the beta to the invited group after those checks pass. [Clerk invitations](https://clerk.com/docs/guides/users/inviting)

**Pass when** an invited user can write, reload, export, and sign out successfully, data isolation passes, and the handoff includes verification results, screenshots, and a documented recovery procedure.

## Notebook appearance and Trash

The owner approved the quick appearance picker, four bundled wallpapers, and Trash on December 9, 2026.

- The pencil opens a live desktop panel or mobile bottom sheet for wallpaper, paper texture, and overlay. Apply saves across devices. Escape and Cancel revert previews. Settings retains private uploads and fit and position controls.
- Move to Trash finishes a pending save, checks the entry revision, and offers Undo for 10 seconds. Trashed entries stay in Trash until restored or permanently deleted with confirmation. Active lists, search, and editor URLs exclude them. The version 1 JSON backup includes an additive `deleted_at` field.
- Apply `20261209090000_entry_trash.sql` before deploying this version. The migration adds a nullable timestamp and a partial index for the Trash listing. Existing entries start active.

Built-in ImageGen created the WebP presets in [public/wallpapers](public/wallpapers). The shared prompt asked for a full-bleed horizontal 3:2 notebook wallpaper, a low-contrast central 55% and upper writing area, painterly realism, fine natural grain, a restrained palette, a usable portrait crop, and no text, watermarks, UI, or framing borders.

- **Pressed Ferns** uses pale ivory handmade paper with detailed pressed fern specimens confined to the corners.
- **Monsoon Hills** uses pale celadon mist over terraced green hills, with the horizon and hill contours in the bottom quarter and a spare upper sky.
- **Rain on the Window** uses a pale slate-blue misted window with delicate raindrops and muted city bokeh near the left and bottom edges.
- **Quiet Library** uses soft warm parchment light in the center and out-of-focus walnut shelves and a small amber lamp along the sides.

### Local verification

- `npm.cmd run lint`, `npm.cmd run typecheck`, and `npm.cmd test` passed. Vitest passed all 8 tests.
- `node --env-file=.env.local --env-file=.env.development.local node_modules/next/dist/bin/next build` passed.
- `node --env-file=.env.local --env-file=.env.development.local node_modules/@playwright/test/cli.js test --output=test-results/appearance-trash-verified` passed all four tests with `PLAYWRIGHT_CHANNEL=msedge` and `DIARY_TEST_PORT=3197`. The browser runs covered desktop and mobile appearance previews, private wallpapers, Trash, Undo, restore, permanent deletion, an interrupted save, a stale tab, and JSON export.
- `node --env-file=.env.local --env-file=.env.development.local e2e/clerk-smoke.mjs` passed with `CLERK_SMOKE_DATA=1` and `DIARY_TEST_PORT=3193`. It verified owner, non-owner, and signed-out access to diary data and Trash, private wallpaper download, and JSON export.
- The Trash migration is applied and listed on the isolated Supabase stack on port 55322. `supabase db advisors --workdir test-results/diary-trash-stack --local --type security --fail-on error` reported no issues.

## After the invite-only release

Prioritize **import from the diary’s own JSON export**. Use feedback to decide whether to add offline drafts, tags, or calendar navigation. Keep public sharing, AI, streaks, and collaboration outside the initial roadmap.

## References

- [Clerk sign-up and sign-in options](https://clerk.com/docs/guides/configure/auth-strategies/sign-up-sign-in-options)
- [Clerk disposable email protection](https://clerk.com/docs/guides/protect/protections/block-disposable-email-addresses)
- [Clerk password rules](https://clerk.com/docs/guides/secure/password-protection-and-rules)
- [Clerk production setup](https://clerk.com/docs/guides/development/deployment/production)
- [Clerk Google OAuth setup](https://clerk.com/docs/guides/configure/auth-strategies/social-connections/google)
- [Penzu formatting reference](https://support.penzu.com/articles/75769-how-to-format-rich-text-in-an-entry)
- [Penzu manual saving reference](https://support.penzu.com/articles/75776-how-do-i-save-an-entry)
- [Penzu focus mode reference](https://support.penzu.com/articles/75762-what-is-zen-mode-and-how-do-i-turn-it-on)
