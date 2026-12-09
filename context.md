# My Diary — Project context and coding-agent instructions

Status: MVP specification · 2026-12-07 · Working name: My Diary

This file is the source of truth for the initial implementation. Read it and inspect the reference image before coding. Preserve existing working functionality when iterating. Update this document when an approved decision changes; do not silently expand scope. The project is a single Next.js application, not a collection of microservices.

## 1. Product vision and persona

Build a private, calm, customizable digital diary inspired by Penzu. The motivating problem is that uploading a custom writing background in existing diary products requires a paid upgrade. The owner wants to write daily in a personal space with their own wallpaper, without an application subscription or unnecessary productivity features.

Primary persona: a computer science developer building a diary for personal use, primarily on a laptop. They create entries, revisit past thoughts, edit them and personalize the writing environment. They value simple navigation, readable typography, reliable saving, privacy and ownership of their data. This is not initially a commercial or collaborative product.

Core experience: sign in → see entries → create or open an entry → write → automatically save → return later with everything intact. Custom backgrounds are a core feature, not decoration to postpone.

## 2. Visual reference

![Approved MVP laptop layout reference](assets/diary-mvp-reference.png)

Open `assets/diary-mvp-reference.png` with vision/image inspection if available. The reference is a generated concept, not an existing implementation. It shows a full-width browser viewport, soft neutral surfaces, a sage New entry button, a navigation sidebar, a searchable entry list, a clear rich-text toolbar, serif diary content over a muted landscape wallpaper, and a save indicator. Do not reproduce browser chrome, sample dates, diary text or the mock domain as actual application elements. Use fictional sample entries only in local development.

Important refinement: the collapse control must hide BOTH navigation and entry-list panels, giving the writer the full available workspace. Keep an accessible restore control visible. Full workspace width does not mean excessively long text lines. The screenshot does not show wallpaper settings; implement those as specified below.

## 3. Scope and priorities

### Required MVP
- Private email/password sign-in; one owner account initially, no public signup.
- All entries, New entry, Settings; searchable entry list sorted by most recently written date, newest first.
- Create, read, edit and delete entries; title, editable diary date, rich text, automatic saving and visible save status.
- Custom image background for the writing surface, plus default neutral background. Upload, preview, change, remove; opacity/overlay and positioning controls. Persist preference across sessions/devices.
- Collapse/restore both side panels (focus mode); keyboard shortcut and Escape to exit.
- Responsive layout, accessible controls, loading/empty/error states, basic JSON export for data ownership.

### Deferred unless explicitly requested
Favorites, trash/recovery UI, multiple journals, tags, mood tracking, calendar, streaks, analytics, AI, social sharing, collaboration, subscriptions, notifications, in-entry photo attachments, offline-first sync, version history, dark theme, native mobile app, per-entry wallpaper overrides and end-to-end encryption. Deletion in MVP must require explicit confirmation; do not implement hidden trash behavior. Consider adding trash before relying heavily on deletion. Editor image button in mockup may be omitted until inline image support exists; wallpaper upload is separate.

## 4. Approved stack

| Layer | Choice | Purpose |
|---|---|---|
| Application | Next.js App Router + React + TypeScript | Full-stack app, server components/actions and client editor |
| Backend | Supabase | PostgreSQL, Auth, private Storage |
| SDK | @supabase/supabase-js, @supabase/ssr | Typed data access and cookie-based auth |
| Styling | Tailwind CSS, CSS variables, limited custom CSS | Responsive design and wallpaper layers |
| UI foundation | shadcn/ui | Accessible component primitives, application shell |
| UI additions | Origin UI | Selective copy-and-paste controls only |
| Editor | Tiptap (open-source extensions) | Rich-text editing and JSON document model |
| Icons | lucide-react | Consistent outlined icon set |
| Fonts | Geist, Lora via next/font | Geist for UI, Lora for diary title/body |
| Validation | Zod | Validate mutations and settings |
| Deployment | Vercel | Next.js hosting |
| Package manager | npm (default) | Commit lockfile and use reproducible installs |

Use stable mutually compatible versions; pin installed versions and commit package-lock.json. Avoid paid Tiptap extensions, paid component packs, separate REST server, Prisma, Redux, Redis, AI SDKs and extra infrastructure. Use local React state/context for shell state; do not add a global store without need.

## 5. Design system

The following are proposed implementation tokens visually matched to the generated reference, not exact pixel samples. Use semantic CSS variables mapped to shadcn theme tokens. Light mode first.

| Token | Hex | Role |
|---|---|---|
| background | #FAF9F8 | App canvas |
| sidebar | #F5F4F2 | Navigation |
| surface | #FCFBFA | List / toolbar |
| foreground | #20221F | Primary UI text |
| editor-foreground | #22211F | Reading text |
| muted-foreground | #656B63 | Secondary text |
| border | #E2E2DE | Fine dividers |
| primary | #647650 | Accessible sage action |
| primary-foreground | #FFFFFF | Button text |
| accent | #E7EBDD | Selected entry / hover |
| accent-foreground | #34432B | Active text |
| ring | #647650 | Focus ring |
| destructive | #B33A3A | Destructive action |

Use Geist 14px UI, 12–13px metadata, Lora 34–40px title and 18–20px writing body with 1.65–1.8 line height. Max readable body width ~760–860px, centered in the writing workspace. Use 4/8px spacing scale, 8–12px radius, subtle borders and almost no shadows. No gradients or glass effects on ordinary controls. Test contrast against every wallpaper; default to a strong light overlay and allow adjustment with a readability warning. Respect reduced motion.

### Desktop layout (1440×900 reference target, flexible)

```text
┌────────────────┬─────────────────────┬──────────────────────────────────┐
│ My Diary [≪]   │ Search entries…    │ [Panel toggle] Tiptap toolbar     │
│ + New entry    │                     ├──────────────────────────────────┤
│ All entries    │ Entry title         │                                  │
│                │ Date / preview      │     Title                        │
│                │                     │     Diary date                   │
│                │ Selected entry      │                                  │
│                │                     │     Diary content                │
│                │ Older entries       │     Custom background            │
│ Settings       │                     │                                  │
│ Sign out       │                     ├──────────────────────────────────┤
│                │                     │ Word count          Saved        │
└────────────────┴─────────────────────┴──────────────────────────────────┘
```

Nav width ~220–250px; entries ~260–320px; editor fills remaining space. Independently scroll entry list and editor, keep toolbar/status reachable. Use full viewport height (`100dvh`) and no fake browser frame. At narrow widths use a Sheet/drawer and single visible editor; back to entries must be easy. Focus mode hides both panels, preserves selected entry and scroll position, and keeps toolbar plus exit button. Persist layout preference locally (non-sensitive). Proposed shortcut Ctrl/Cmd+Shift+F, avoid conflicts and provide tooltip.

### UI component mapping
- shadcn Sidebar or custom CSS grid with Sidebar controls, Button, Input, ScrollArea, Separator, Tooltip, DropdownMenu, Dialog, AlertDialog, Slider, Select, Label, Skeleton, Sheet, Sonner.
- Origin UI: optionally use a search input, segmented control or settings form pattern where it improves usability; prefer existing shadcn primitives over duplicates. Verify license and installation instructions before copying.
- Lucide: BookOpen, Plus, FileText, Search, Settings, PanelLeftClose, PanelLeftOpen, Image, Check, Cloud, Trash2, Undo2, Redo2, LogOut (verify exports against installed version). Icon-only buttons need accessible names.
- Tiptap toolbar: paragraph/heading selector, bold, italic, underline, strike, bullet/ordered list, blockquote, link, undo/redo. Use active/disabled states and tooltips. No collaborative or paid features.

### Settings and background UX
Settings dialog or page: Background section with default/custom choice, upload, thumbnail preview, reset/remove, overlay slider, position selector (center/top/bottom), fit cover/contain. Default overlay 80% white; actual opacity is a design default. Background sits under title/body and above base canvas, not behind navigation or toolbar. Use CSS pseudo-element or absolute layer with pointer-events:none, independent image and overlay opacity; do not reduce text opacity. Background is global per user initially. Preview unsaved changes; Save/Cancel. Validate JPEG/PNG/WebP, strictly under 2 MB, reject SVG and executable formats, verify actual file type where practical. Upload to a private bucket with unique object name. Use signed URL for rendering, refresh before expiration, never store signed URL in DB. On replacement: upload new, persist new path, then delete old; if DB write fails clean up new object and keep previous wallpaper. On remove: persist null first, then delete old; surface cleanup failures without losing preference. Never delete shared/unowned paths.

## 6. Architecture

```mermaid
flowchart TD
  B[Browser: React shell and Tiptap] --> N[Next.js App Router on Vercel]
  N --> A[Supabase Auth / cookie session]
  N --> D[Supabase PostgreSQL / RLS]
  B -->|Authenticated private upload| S[Supabase Storage / RLS]
  N -->|Authorized signed URL| S
  B -->|Autosave via server action| N
```

Server components: authenticate and load initial list/entry/settings. Client components: editor, sidebar, search, focus mode, settings previews. Server actions: create/update/delete entries, save preferences, export data or use an authenticated route for export. Use user-scoped Supabase server client for each request; RLS remains final boundary. Direct authenticated browser Storage upload is acceptable under bucket policies. Do not introduce an extra API service. Use explicit no-store/private caching for personal data and signed URLs; never cache across users. No real-time subscription required. Validate all inputs server-side, reject mismatched ownership, and avoid leaking entry body in logs or error telemetry.

### Suggested file layout

```text
context.md
assets/diary-mvp-reference.png
app/
  layout.tsx                 # fonts and global styles
  globals.css
  page.tsx                   # redirect based on verified session
  login/page.tsx
  (diary)/layout.tsx         # protected shell
  (diary)/entries/page.tsx   # list / empty state
  (diary)/entries/[id]/page.tsx
  (diary)/settings/page.tsx  # or dialog in shell
  actions/entries.ts
  actions/preferences.ts
  api/export/route.ts
components/
  ui/                        # shadcn owned sources
  diary/diary-shell.tsx
  diary/navigation.tsx
  diary/entry-list.tsx
  diary/entry-editor.tsx
  diary/editor-toolbar.tsx
  diary/save-status.tsx
  diary/background-settings.tsx
  diary/background-surface.tsx
hooks/use-autosave.ts
lib/supabase/client.ts
lib/supabase/server.ts
lib/supabase/proxy.ts
lib/validation.ts
lib/database.types.ts
proxy.ts                     # or middleware.ts for installed Next version
supabase/migrations/
.env.example
```

Use folder paths as guidance, not rigid rules. Prefer server/client boundaries that minimize hydration and data loading. Tiptap must be a client component with SSR-safe initialization (`immediatelyRender: false` when supported). Initialize once per selected entry; flush pending edits before switching or remount safely by entry ID. Do not call setContent on each render; avoid triggering autosave on initial hydration.

## 7. Database and storage

Single diary per user. Do not create journals, attachments or subscription tables prematurely. Auth identity lives in `auth.users`. Two application tables: `entries` and `user_preferences`. Store structured Tiptap JSON as canonical content, with derived plain text for search and export. Date is a date-only field in the user's local calendar; timestamps are UTC. Default date should come from the browser's local date, not UTC truncation (owner timezone Asia/Kolkata).

```mermaid
erDiagram
  AUTH_USERS ||--o{ ENTRIES : owns
  AUTH_USERS ||--o| USER_PREFERENCES : configures
  ENTRIES {
    uuid id PK
    uuid user_id FK
    text title
    jsonb content
    text content_text
    date entry_date
    bigint revision
    timestamptz created_at
    timestamptz updated_at
  }
  USER_PREFERENCES {
    uuid user_id PK
    text background_path
    integer background_overlay
    text background_position
    text background_fit
    timestamptz updated_at
  }
```

### Proposed initial migration (review and test locally before production)

```sql
create table public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default '' check (char_length(title) <= 300),
  content jsonb not null default '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb
    check (jsonb_typeof(content) = 'object' and content->>'type' is not distinct from 'doc'),
  content_text text not null default '',
  entry_date date not null,
  revision bigint not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index entries_owner_date_idx on public.entries(user_id, entry_date desc, created_at desc);

create table public.user_preferences (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  background_path text check (background_path is null or split_part(background_path, '/', 1) = user_id::text),
  background_overlay integer not null default 80 check (background_overlay between 0 and 100),
  background_position text not null default 'center' check (background_position in ('center','top','bottom')),
  background_fit text not null default 'cover' check (background_fit in ('cover','contain')),
  updated_at timestamptz not null default now()
);

create function public.touch_diary_row() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger entries_touch before update on public.entries for each row execute function public.touch_diary_row();
create trigger preferences_touch before update on public.user_preferences for each row execute function public.touch_diary_row();

alter table public.entries enable row level security;
alter table public.user_preferences enable row level security;
revoke all on public.entries, public.user_preferences from anon, public;
grant select, insert, update, delete on public.entries to authenticated;
grant select, insert, update, delete on public.user_preferences to authenticated;

create policy entries_select on public.entries for select to authenticated using ((select auth.uid()) = user_id);
create policy entries_insert on public.entries for insert to authenticated with check ((select auth.uid()) = user_id);
create policy entries_update on public.entries for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy entries_delete on public.entries for delete to authenticated using ((select auth.uid()) = user_id);
create policy preferences_select on public.user_preferences for select to authenticated using ((select auth.uid()) = user_id);
create policy preferences_insert on public.user_preferences for insert to authenticated with check ((select auth.uid()) = user_id);
create policy preferences_update on public.user_preferences for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy preferences_delete on public.user_preferences for delete to authenticated using ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('diary-backgrounds','diary-backgrounds',false,1999999,array['image/jpeg','image/png','image/webp']);

create policy backgrounds_read on storage.objects for select to authenticated
using (bucket_id = 'diary-backgrounds' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy backgrounds_upload on storage.objects for insert to authenticated
with check (bucket_id = 'diary-backgrounds' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy backgrounds_delete on storage.objects for delete to authenticated
using (bucket_id = 'diary-backgrounds' and (storage.foldername(name))[1] = (select auth.uid())::text);
```

Use `<user_uuid>/<random_uuid>.<validated-extension>` object paths and `upsert: false`; no update policy needed for unique uploads. Storage object removal uses Storage API, not SQL deletion. Confirm bucket MIME/size limits and test RLS with two independent test users and unauthenticated access. Verify Data API exposure settings and authenticated grants. Use generated database types. SQL is a proposed starting point, not an applied or tested migration. No service-role key needed by the application.

Search: MVP case-insensitive title and plain-text search, debounce 250–350ms, bound/paginate results (e.g. 50 entries), escape wildcard and filter syntax safely or use a parameterized security-invoker query. Do not load every entry body in the list. Add PostgreSQL full-text index only if needed. Sort by entry_date desc, created_at desc, id desc for deterministic pagination. Derive content_text on trusted server from validated editor JSON; keep synchronized on every save. Use a sensible document size limit (proposed 1 MiB serialized JSON) and validate allowed node/mark types and link protocols.

## 8. Entry lifecycle and autosave

- New entry creates one blank row with local diary date and an empty Tiptap doc; redirect/select it after successful creation. Use a pending state to prevent duplicate creation. Show Untitled in the list for empty title, not as a forced stored value.
- Load one entry by ID with verified session and RLS. Unknown/foreign IDs return generic not-found. Title, date and editor changes share a single save pipeline.
- Debounce saves ~700ms after changes; serialize requests per entry. Send a snapshot with entry ID, content, title, date and expected revision. Update using ownership + ID + revision filter, set revision to expected + 1; verify one row returned. On zero rows, do not overwrite: show conflict or missing entry, allow reload or copy/export local draft. This prevents stale requests and most multi-tab lost updates through the normal app path.
- Keep a dirty generation counter; only report Saved when the newest local generation has been acknowledged. States: Saving…, All changes saved, Offline / not saved, Save failed — Retry, Conflict — review. Use an accessible status region; avoid a toast for every save.
- Flush pending edits on navigation, selection change and explicit Ctrl/Cmd+S. Block/confirm in-app navigation if flush fails; preserve local editor content. A beforeunload warning is best-effort only, not a save guarantee. Do not rely on an async unload request. No persistent sensitive browser drafts by default; warn that closing while unsaved can lose edits. Offline-first recovery is a future feature.
- Delete via explicit confirmation; cancel pending save and resolve in-flight operations before deleting. Confirm successful server deletion before removing item; select next entry or empty state. MVP delete is permanent. Do not add favorites/trash UI now.
- Derive word count from the editor plain text, show zero for blank content. Update sidebar title/date after successful saves without destroying editor state.
- Export authenticated user's entries in versioned JSON with title, date, document JSON, text and timestamps; include background preferences but not expiring URLs. Offer separate original wallpaper download in Settings. No claims that JSON export contains image bytes. Never log exported content or store it publicly.

## 9. Authentication, privacy and security

1. Create a Supabase project. Manually create/invite the owner email in Auth, set a strong password, verify login, then disable new-user signup and anonymous sign-ins. No signup page. Keep recovery available via configured email workflow or dashboard-managed owner reset; verify redirect allowlist.
2. Use official Supabase SSR cookie pattern with browser/server clients and session refresh proxy (middleware on older Next.js). Verify identity server-side using `getClaims()` or `getUser()` as appropriate per current docs; do not authorize on `getSession()` alone. Protect routes AND each mutation. RLS must protect against direct API access independent of UI.
3. Use only public URL + publishable key in browser; no service role/secret in any NEXT_PUBLIC env var, commits, logs or screenshots. Keep real .env.local ignored. Do not build a privileged admin API.
4. Disable public Storage buckets. Use short-lived signed URLs (e.g. one hour) with refresh; signed URLs are bearer links, avoid logging them. Enforce ownership at DB and object policy levels.
5. Validate editor nodes, marks, URLs (http/https/mailto only where appropriate), date and sizes. Use Tiptap's structured rendering, not raw untrusted HTML. Avoid unsafe HTML injection. Validate wallpaper metadata and enforce bucket restrictions. Protect against malicious uploads; consider re-encoding raster files if additional assurance is needed.
6. No session replay, third-party analytics, external AI calls, public journal pages, public search indexing or private content in error reports. Use noindex on authenticated routes as supplemental protection, never as authentication.
7. Supabase RLS and transport encryption are not end-to-end encryption. The service/database operators with privileged access may access plaintext; this MVP is private by access control only. Decide before using it for highly sensitive content. Encrypted diary and offline recovery require separate design.
8. Back up periodically; verify export readability. Free hosting quotas/inactivity policies can change and projects may be paused. No paid services assumed, no guarantee of indefinite free hosting.

## 10. Bootstrap and configuration

If the repo already exists, inspect package.json, lockfile, existing structure and git status first; do not overwrite working code. Otherwise use the official Supabase Next.js template or a clean Next.js App Router app. Example bootstrap (check installed CLI docs):

```bash
npx create-next-app@latest my-diary -e with-supabase
cd my-diary
# If not already configured:
npx shadcn@latest init
npx shadcn@latest add button input sidebar scroll-area separator tooltip dropdown-menu dialog alert-dialog slider select label skeleton sheet sonner
npm install @tiptap/react @tiptap/pm @tiptap/starter-kit lucide-react zod
# Install individual Tiptap extensions only if not already in StarterKit.
# Ensure @supabase/supabase-js and @supabase/ssr are installed by the starter.
```

Check Tiptap extension inventory for the installed version before adding underline/link etc.; duplicate extensions cause conflicts. Optionally adopt the open-source Tiptap Simple Editor template as a starting point but trim unwanted controls and dependencies. Verify template licensing. Do not install a premium subscription package. Use Geist and Lora from `next/font/google` (or equivalent supported Geist package), expose CSS font variables and avoid runtime external font requests. Install only Origin UI components actually used, following their current registry/source instructions. Configure Tailwind according to the installed major version, do not mix v3/v4 syntax.

`.env.example`:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
```

Use .env.local for actual values; on legacy projects only, adapt the key variable to the supported anon key setup. Never populate with guessed secrets. Configure Supabase Auth Site URL and allowed callback/reset URLs for localhost and production; avoid broad production wildcard redirects. Configure Vercel environment variables for appropriate environments; previews should use a separate development project or avoid production personal data. Do not expose the database URL in the browser.

### Database configuration workflow
- Use Supabase CLI local development (Docker if available), inspect CLI version/help, initialize and create a named migration via the CLI; review migration SQL above before applying. CLI configuration file format and hosted flags depend on version. Do not assume older config.toml conventions. If local stack unavailable, use a separate development Supabase project with owner approval.
- Apply locally, generate typed DB definitions, run security/database advisors when available and test owner/non-owner/unauthenticated access. Never execute migrations against production without owner approval. Keep migration history in git; no destructive resets on production.
- Configure private `diary-backgrounds` bucket and verify upload/read/delete policies, limits, signed URL expiry and cleanup. Verify table Data API exposure and privileges.
- Set up owner account and disable signup. Seed fictional data only in local dev; never commit personal entries or wallpapers.

## 11. Implementation roadmap

Implement in small reviewable milestones. At each milestone run lint/typecheck/build as appropriate, report changed files and known limitations. Do not stop at static mockups.

- [x] M0: bootstrap Next.js, TypeScript, Tailwind, local fonts and UI primitives, environment template, and setup documentation.
- [x] M1: desktop shell, list selection, responsive drawer, focus mode, and accessible empty state.
- [x] M2: Supabase migrations, owner login/signout, protected routes, typed client, and local data and Storage isolation tests.
- [x] M3: entry CRUD, search, pagination, Tiptap editor and toolbar, and revision-checked autosave.
- [x] M4: background Settings, private upload, preview, overlay/fit/position, persistence, and removal.
- [x] M5: export, keyboard and mobile checks, error/loading states, and deployment documentation.
- [ ] Deploy and smoke-test only after the owner approves and the target is configured.

## 12. Definition of done / acceptance tests

| Scenario | Expected outcome |
|---|---|
| Signed-out visitor accesses entries URL | Redirect to login; direct API cannot read private rows |
| Owner signs in / signs out | Correct route and session behavior; private data cleared from visible UI on signout |
| User creates an entry | Exactly one persisted row, editable title/date/body |
| User types quickly | Debounced serial save; newest content survives reload |
| User switches entry during save | No edits written into another entry; failed save visibly handled |
| Two tabs edit same revision | Conflict detected; no silent last-write-wins via normal app workflow |
| Network fails during save | Dirty text remains in current session; retry available, not falsely Saved |
| Search and sorting | Matching title/body; stable order; no other user's rows |
| Delete canceled / confirmed | No deletion on cancel; confirmed removal only; generic failure message on error |
| Wallpaper uploaded | Private file, valid type/size, correct opacity and readable text |
| Wallpaper replaced or reset | Old image safely cleaned up after preference update; persists on refresh |
| Other authenticated test account accesses row/object | SELECT/INSERT-for-other/UPDATE/DELETE denied or zero affected; no leaked signed URL |
| Focus mode entered/exited | Both side panels hidden/restored; selected entry and edits preserved |
| Keyboard/mobile viewport | Navigation reachable, toolbar usable, focus visible, no horizontal page overflow |
| Export | Valid versioned JSON, only owner data, no credentials or signed URLs |
| Build / deployment | Typecheck, lint and production build pass; auth works on deployed domain |

Use Vitest or existing test runner for validation/autosave logic and Playwright or existing E2E tooling for user journeys. Prefer tests that exercise actual RLS with nonprivileged credentials. Run `npm run lint`, `npx tsc --noEmit`, `npm run build`, and configured test scripts; adapt to project scripts. Record exact tests run; do not claim unrun tests passed.

## 13. Vercel deployment

Push reviewed source to a private Git repository (personal project). Import into Vercel, select Next.js preset, configure environment variables, and use an eligible personal hosting plan. Apply reviewed Supabase migrations before production smoke testing. Set production Auth Site URL and exact allowed redirect URLs. Verify login, save after reload, private wallpaper upload/refresh, focus mode and export in deployed app. Monitor usage limits and keep a local backup. Do not enable analytics by default. Deployment is not complete until these checks are performed.

## 14. Agent working rules

- Read this context and inspect the local UI image first. Follow current official docs, not guessed APIs; inspect installed versions. Ask owner before major scope changes, destructive operations, paid services or external deployment.
- Keep code typed, readable and modular; use server/client boundaries correctly, reusable UI primitives and semantic tokens. No unnecessary abstraction. Use plain accessible labels and small UX details rather than flashy effects.
- Never substitute a static screenshot for working functionality; the image is a reference, not the runtime background. Use neutral background initially and allow owner to upload their own image.
- Maintain `context.md` as living product context. Append dated decisions with rationale, changed scope and migration implications. Keep actual diary contents, passwords and secrets out of agent context, commits and AI tool calls.
- Proposed defaults chosen for this spec: one global wallpaper, permanent confirmed delete without trash UI, email/password auth, basic JSON export, light theme, an 80% overlay. These are reversible choices, not explicit user mandates. Favorites and trash can be added later without changing the core goal.

## 15. Official references

- Next.js: https://nextjs.org/docs
- Supabase Next.js starter: https://supabase.com/docs/guides/getting-started/quickstarts/nextjs
- Supabase SSR: https://supabase.com/docs/guides/auth/server-side/creating-a-client
- Supabase RLS: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase Storage policies: https://supabase.com/docs/guides/storage/security/access-control
- Supabase changelog: https://supabase.com/changelog.md
- shadcn/ui: https://ui.shadcn.com/docs
- Origin UI: https://originui.com/
- Tiptap Next.js: https://tiptap.dev/docs/editor/getting-started/install/nextjs
- Tiptap Simple Editor: https://tiptap.dev/docs/ui-components/templates/simple-editor
- Lucide: https://lucide.dev/guide/packages/lucide-react
- Vercel: https://vercel.com/docs

## 16. Decision log

- 2026-12-07: Initial MVP scope and stack established from conversation and generated laptop reference. Supabase SSR documentation and changelog consulted for setup direction; other links are implementation references to verify before installing. No app has been coded, no database migration applied, no deployment performed. Next implementation milestone: M0.
- 2026-12-07: Implemented M0–M5. Wallpaper bytes travel directly from the browser to private Storage using a signed upload token. The app validates the object before changing the saved preference. Production deployment remains pending owner approval.
- 2026-12-07: The owner selected Supabase Cloud and restricted wallpaper uploads to less than 2,000,000 bytes. Created the free My Diary project in Mumbai, applied the database and bucket migrations, and set the hosted API URL and publishable key in .env.local. The owner account and disabling public signup remain pending.
- 2026-12-08: The owner approved Phase 1 of [the implementation plan](plan.md). Clerk replaces Supabase Auth for the app's public signup and sign-in, with Google, email/password, email-code verification, and password recovery. Verified Clerk sessions land in a private empty diary pending the Phase 2 data integration. The local Playwright fixture still exercises the legacy editor against isolated Supabase data.
- 2026-12-08: The owner chose an invite-only first production release. Development keeps open, verified signup. Production invitations will be managed in Clerk, and the production release and any later opening of signup each require separate approval. The revised [implementation plan](plan.md) records the phase acceptance checks and the work planned after the invite-only release.
- 2026-12-08: The owner approved Phase 2. Diary requests use regular Clerk session tokens with Supabase's native integration and publishable key. A database administrator configures the exact Clerk issuer for each environment. The forward migration preserves legacy UUID ownership as text and replaces the old access policies. New Clerk subjects start empty, including accounts with a matching email. Hosted cutover requires verified database and wallpaper backups plus a before-and-after count comparison.
- 2026-12-09: Phase 3 combines the navigation and month-grouped entries in one sidebar and uses the same sidebar in the mobile drawer. The default writing surface is ruled ivory paper, with the original private wallpaper options still available. Manual saves and retries use the same revision check as autosave. A conflicted draft can be downloaded as JSON, and reloading the saved version requires confirmation before discarding the in-memory draft.
- 2026-12-09: Phase 4 replaces the browser-only Supabase Auth fixture with disposable Clerk development accounts on isolated Supabase data. Browser release checks run the optimized Next.js build. No additional database migration is required for this phase. The custom-domain deployment, hosted backup and cutover, and test invitations remain gated by separate release approval.

- 2026-12-09: Approved the whole-app [UI/UX polish](improvements.md). Mobile formatting uses a compact toolbar, save recovery stays with the editor status, and entry navigation, wallpaper settings, and sign-in receive targeted refinements. Diary autosave continues to write directly to Supabase after the existing debounce. Redis and batched writes are deferred.

### Phase 1 visual browser check

Microsoft Edge 158 rendered login, signup, and email verification at 1440 × 900 and 390 × 844. Captured both viewports for each screen with a fictional Clerk test address. Email signup, password sign-in, and password recovery completed in the browser. The owner confirmed with a screenshot that signing in with Google reached the development diary's signed-in empty state.

### Phase 1 satisfactory check

The Clerk development instance accepted an eight-character password and rejected a seven-character password and a known disposable email domain. A pending verification and a signed-out session both redirected to `/login` on private pages. The signed-in preview opened at `/entries`; diary data endpoints returned 401 before the Phase 2 integration.

- `npm run lint`, `npm run typecheck`, `npm test` (8 passed), and `npm run build` passed.
- `node node_modules/next/dist/bin/next start --port 3181 --hostname localhost` served the production build for `node --env-file=.env.local e2e/clerk-smoke.mjs`. All automated Clerk checks passed.
- `$env:PLAYWRIGHT_CHANNEL='msedge'; npm run test:e2e` passed the loopback editor journey. The setup and live Storage cases skipped in that run.
- `$env:DIARY_E2E_SETUP='1'; $env:PLAYWRIGHT_CHANNEL='msedge'; npm run test:e2e` passed the missing-Supabase setup case. The editor and live Storage cases skipped in that run.
- The expanded `node --env-file=.env.local e2e/clerk-smoke.mjs` check in Edge at 1440 × 900 and 390 × 844 passed keyboard focus on the verification code, incorrect-code feedback, resend, and correct-code signup. With the browser's Back/Forward cache enabled, Back, refresh, and a direct entry URL redirected to login after sign-out. Revoking the fictional test session in Clerk while the diary was open blocked access after the existing token expired. The automated Google check reached the provider, and the owner's manual sign-in reached the diary. Returning Google sign-in after sign-out remains to be checked.

### Phase 2 verification

- The approved Clerk development integration is enabled. An ignored `.env.development.local` points local development at the isolated Supabase stack. The hosted cutover awaits separate approval and backup verification.
- `supabase migration up` against the isolated stack preserved one legacy entry, one preferences row, and one private wallpaper object. The before-and-after SQL snapshots matched for owner values, IDs, revisions, dates, content, paths, and object metadata. The stored wallpaper bytes matched the original fixture. `supabase migration list` showed the forward migration applied. `supabase db advisors --type security --fail-on error` found no issues on the isolated stack.
- `node --env-file=.env.local --env-file=<local-test-env> e2e/clerk-smoke.mjs` with `CLERK_SMOKE_DATA=1` passed in Microsoft Edge 158 against the production build connected to loopback Supabase. Two Clerk development sessions, a signed-out visitor, and a legacy Supabase session exercised the app, Data API, and Storage. The same-email Clerk account started empty. The owner saved and reloaded a fictional entry, uploaded and downloaded a private wallpaper, and exported 21 entries. The export parsed with every expected date and rich-text document. The direct access integration rejected the 2,000,000-byte upload and accepted 1,999,999 bytes.
- `npm run lint`, `npm run typecheck`, `npm test` (8 passed), and `npm run build` passed. `npm run test:e2e` with `PLAYWRIGHT_CHANNEL=msedge` passed the loopback editor and 22-entry export. A separate run with `DIARY_E2E_SETUP=1` passed the missing-configuration case. The legacy live-Storage browser case skipped in those fixture runs. Live Storage passed in the Clerk data run.
- The same Clerk smoke command with `CLERK_SMOKE_DATA=0` passed signup, verification and resend, password sign-in and recovery, sign-out and browser Back, session revocation, and navigation to the Google OAuth provider.
- Captured the empty diary at 1440 × 900 and 390 × 844 and a saved fictional entry at 1440 × 900 with the Clerk data smoke test.

### Phase 3 verification

- `npm run lint`, `npm run typecheck`, `npm test` (8 passed), and `npm run build` passed.
- In Microsoft Edge 158, `node node_modules/@playwright/test/cli.js test --output=test-results/phase3-writing` passed both writing cases. The three cases requiring separate fixture settings passed in the runs below. The writing checks covered formatting after reload, month grouping, search and pagination with a selected entry, a 32-entry export, and scroll restoration in focus mode.
- `node node_modules/@playwright/test/cli.js test --grep 'preserves the draft' --output=test-results/phase3-recovery` passed the interrupted save, blocked entry switch, JSON draft download, retry, two-tab conflict, and confirmed reload of the saved version.
- With `DIARY_E2E_EMPTY=1`, `node node_modules/@playwright/test/cli.js test --grep 'creates the first entry' --output=test-results/phase3-first-entry` passed at 1440 × 900 and 390 × 844. Each first-entry action created one row, focused the title, and required confirmation to delete. The `DIARY_E2E_SETUP=1` run with `--grep 'explains setup' --output=test-results/phase3-setup` also passed.
- With `SUPABASE_TEST_*` set for a disposable account on the isolated local stack, `node node_modules/@playwright/test/cli.js test --grep 'uploads, writes with' --output=test-results/phase3-wallpaper` passed private wallpaper upload, reload, writing and scrolling in mobile focus mode, download, and removal.
- Screenshots of the normal and focused notebook, first-entry flow, and mobile wallpaper are stored in the corresponding ignored Playwright output directories under `test-results`. Invite-only release verification remains in Phase 4.

### Phase 4 verification

- `npm run lint`, `npm run typecheck`, `npm test` (8 passed), and `npm run build` passed. The production build used Clerk development keys and the isolated loopback Supabase stack.
- `npm run test:e2e -- --output=test-results/phase4-verified` with `PLAYWRIGHT_CHANNEL=msedge` and `DIARY_TEST_PORT=3183` passed all four cases in Edge 158. The 1440 × 900 desktop and 390 × 844 mobile runs covered first-entry creation, writing after reload, sign-out, and private wallpaper. A downloaded 32-entry JSON export opened and matched every expected entry. Screenshots under `test-results/phase4-verified` cover the normal and focused notebook, first entries on both viewports, save recovery, and wallpaper.
- The 1280 × 720 save-recovery browser case interrupted the save, then attempted an entry switch, opening Settings, and sign-out. Each action stayed on the entry with Retry and Download draft available. After recovery, each action waited for the pending save and the new text survived reopening the entry. A second tab produced a revision conflict and the draft remained downloadable before the saved version was reloaded.
- `node e2e/clerk-smoke.mjs` with `CLERK_SMOKE_DATA=0` and `DIARY_TEST_PORT=3182` checked desktop and mobile sign-in and signup screens, email verification and resend, password rules and recovery, Back and direct-route access after sign-out, and session expiry after revocation. Google reached the OAuth provider. A returning Google account and production invitations still require a check on the approved deployment.
- `node e2e/clerk-smoke.mjs` with `CLERK_SMOKE_DATA=1` and `DIARY_TEST_PORT=3184` passed with two Clerk development accounts. It checked private routes, export, a 21-entry rich-text export, and wallpaper against the production build. `node --test --test-isolation=none supabase/tests/access.integration.mjs` passed separately using fresh tokens for two disposable Clerk development sessions. The test checked owner, non-owner, and signed-out database and Storage behavior and the 2 MB upload boundary.
- Early browser runs encountered loopback REST timeouts. The isolated REST service and gateway were restarted. Studio and analytics were paused during the successful reruns and restored afterward. The isolated stack returned to its baseline of one legacy entry, one preference row, and one private wallpaper after the disposable runs.
- Hosted backup verification, Vercel deployment, and Clerk production invitations require separate release approval. Production acceptance still requires an invited account and an uninvited account tested through direct signup and Google on the deployed domain.
