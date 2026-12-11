# Daytrace

A private diary with Clerk sign-in, rich-text autosave, a customizable writing background, and JSON export.

## Run the diary

Run `npm ci` with Node.js 22 or newer. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` from the Clerk **development** instance. Run `npm run dev`, then open [sign in](http://localhost:3000/login) or [create an account](http://localhost:3000/sign-up).

Configure the development instance in the Clerk dashboard.

- Under **User & authentication**, allow public signup, require an email address, and require an email verification code at signup. Enable passwords and set **Update password requirements** to an eight-character minimum with all character-class requirements off.
- Under **SSO connections**, enable Google for sign-in and signup.
- Under **Restrictions**, enable **Block sign-ups that use disposable email addresses**.

Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the Supabase project you configure below. Sign in to open the private diary. Each Clerk account starts with an empty diary.

## Connect Clerk to Supabase

Enable the native Supabase integration in the Clerk dashboard so the standard session token includes `"role": "authenticated"`. Register the same Clerk instance domain in **Authentication → Third-Party Auth** in the Supabase dashboard. For a loopback stack, enable `auth.third_party.clerk` and set its `domain` in a local copy of `supabase/config.jsonc`, then run `npx supabase start` with Docker running. Put the loopback URL and publishable key in `.env.development.local` to use that stack with `npm run dev`. Use separate Clerk issuers for isolated development and production. [Supabase Clerk integration](https://supabase.com/docs/guides/auth/third-party/clerk)

Apply the migrations to the intended project. Then use the database administrator connection to record the exact Clerk token issuer. Use the Frontend API URL with `https://` and no trailing slash. The policies deny access until this row exists.

```sql
insert into diary_private.clerk_config (issuer)
values ('https://example.clerk.accounts.dev')
on conflict (singleton) do update set issuer = excluded.issuer;
```

### Existing hosted data

Schedule the hosted cutover after owner approval. Before applying the migration, pause writes, verify a restorable database backup that includes the legacy Auth users, and copy the private wallpaper bytes separately. Record the backup references and counts for `public.entries`, `public.user_preferences`, and `storage.objects` filtered to `bucket_id = 'diary-backgrounds'`. Verify the CLI is linked to the intended project and review `npx supabase db push --remote --dry-run` before applying. After applying the migration and configuring the issuer, compare those counts and verify the preserved entry IDs, ownership values, revisions, dates, and object paths before reopening writes.

Legacy rows and objects retain their UUID owners. After cutover their records are retained for recovery and legacy sessions no longer have diary access. A Clerk account with a matching email starts empty. If verification fails, keep writes paused and use the verified backups to restore the prior application and database together. If Clerk users have already written entries, preserve their new data separately before restoring.

The writing toolbar shows save status. Use Ctrl/Cmd+S to save immediately, Ctrl/Cmd+Shift+F to toggle focus mode, and Escape to restore the panels. If a save fails or another session changed the entry, the editor can download the unsaved draft. Settings accepts JPEG, PNG, and WebP wallpaper images under 2 MB (2,000,000 bytes) and offers a separate wallpaper download and versioned JSON export.

## Verification

```sh
npm run lint
npm run typecheck
npm test
npx playwright install chromium
```

Load the four values in `.env.example` into the terminal before building and testing. Use Clerk development keys with Test mode enabled and the URL and publishable key of an isolated, migrated loopback Supabase stack. Use these same values for both the build and the tests. Next.js bundles the public values into the production build.

```sh
npm run build
npm run test:e2e
```

Playwright starts the production build on `http://localhost:3181` and creates disposable Clerk users and fictional entries. Set `PLAYWRIGHT_CHANNEL=msedge` to use Microsoft Edge. Screenshots are under `test-results`. For the Clerk smoke checks, start the same build in one terminal and run the smoke script from a second terminal with the same environment.

```sh
npm run start -- --hostname localhost --port 3181
node e2e/clerk-smoke.mjs
```

Set `CLERK_SMOKE_DATA=1` for the two-account data smoke and direct Supabase access integration check. Set `DIARY_TEST_PORT` if you run Playwright or start the smoke server on a different localhost port. The smoke script uses Edge by default and writes screenshots to `test-results/clerk-smoke`.

To repeat the legacy migration check, start an isolated local stack with the migrations preceding Clerk ownership. Create a confirmed fictional Supabase Auth user with a fresh `+clerk_test@example.com` address and seed one entry, one preference row, and one private wallpaper owned by their UUID. Record their counts and values, apply the Clerk ownership migration, configure the issuer, and compare the records. Run the data smoke with `CLERK_SMOKE_LEGACY_EMAIL`, `CLERK_SMOKE_LEGACY_PASSWORD`, `CLERK_SMOKE_LEGACY_ENTRY_ID`, and `CLERK_SMOKE_LEGACY_WALLPAPER_PATH` from the seed to verify that the Clerk account with the matching email stays isolated.

To run the direct test separately, set `SUPABASE_TEST_URL` and `SUPABASE_TEST_PUBLISHABLE_KEY` for the local stack. Set `SUPABASE_TEST_OWNER_ID`, `SUPABASE_TEST_OWNER_TOKEN`, `SUPABASE_TEST_OTHER_ID`, and `SUPABASE_TEST_OTHER_TOKEN` from two fresh disposable Clerk sessions. Run the command before the tokens expire.

```sh
node --test --test-isolation=none supabase/tests/access.integration.mjs
```

## Invite-only production release

1. After release approval, import the private repository into Vercel using the Next.js preset. Add the diary's custom domain in the Vercel project, apply the DNS records Vercel provides, and confirm HTTPS. Record the deployed commit and the prior compatible deployment. [Vercel custom domains](https://vercel.com/docs/domains/set-up-custom-domain)
2. Create a separate Clerk production instance for that domain and complete the Clerk DNS verification. Reapply the verified email/password settings and select **Invite-only** on the Clerk dashboard's **Access mode** page before the production site accepts traffic. Set the production Clerk keys and the dedicated production Supabase URL and publishable key in Vercel's **Production** environment, then build with those values. Preview and local builds use development keys and isolated data. [Clerk production setup](https://clerk.com/docs/guides/development/deployment/production) · [Clerk access modes](https://clerk.com/docs/guides/secure/restricting-access) · [Vercel environment variables](https://vercel.com/docs/environment-variables)
3. Create production Google OAuth web credentials in Google Cloud. Add the diary's HTTPS origin and the exact authorized redirect URI shown in the Clerk production Google connection. Set the Google client ID and secret in that Clerk connection. [Clerk Google OAuth setup](https://clerk.com/docs/guides/configure/auth-strategies/social-connections/google)
4. Before the hosted cutover, restore the database backup into an isolated recovery target and check the legacy Auth, entry, and preference counts. Verify the separate private wallpaper copy against the object paths and file hashes. Record the recovery point and follow the hosted-data procedure above. Apply the reviewed migrations, configure the production Supabase native Clerk integration and exact issuer, and verify the before-and-after counts before opening writes. [Supabase backups](https://supabase.com/docs/guides/platform/backups)
5. Send test invitations from the Clerk dashboard. With controlled test addresses, verify acceptance and returning sign-in, writing, reload, private wallpaper, a download that opens as JSON, and sign-out on desktop and mobile. With a separate uninvited address, verify both direct signup and Google signup are blocked. Confirm owner, other-user, and signed-out data isolation before inviting the beta group. Record sanitized results and screenshots. Keep credentials, diary content, and signed URLs out of logs. [Clerk invitations](https://clerk.com/docs/guides/users/inviting)

### Rollback

Pause writes and invitations while assessing the failure. For an app-only failure, roll back to a deployment compatible with the current schema and Clerk issuer, then confirm sign-in and data access before reopening. For a failed ownership cutover, preserve post-cutover writes and wallpaper separately, restore the verified database recovery point and matching wallpaper objects, restore the matching auth configuration, and deploy the prior compatible app. Recheck record counts and access isolation before reopening. [Vercel instant rollback](https://vercel.com/docs/instant-rollback) · [Supabase backups](https://supabase.com/docs/guides/platform/backups)
