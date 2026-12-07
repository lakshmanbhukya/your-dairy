# Repository Guidelines

## Project Structure & Module Organization

Read [`context.md`](context.md) for the My Diary MVP scope, architecture, implementation milestones, and acceptance scenarios. Review [`assets/diary-mvp-reference.png`](assets/diary-mvp-reference.png) before UI work. Use it as a layout reference. Record approved product or architecture changes in the decision log in `context.md`.

This is a single Next.js App Router application. Routes and server actions live in `app/`, the client shell and Tiptap editor in `components/diary/`, and shared validation and data access in `lib/`. Supabase migrations and the access integration test live in `supabase/`. Unit tests live in `tests/` and Playwright tests in `e2e/`.

## Build, Test, and Development Commands

Run these from the repository root. Commit `package-lock.json` with dependency changes. See [README.md](README.md) for local Supabase setup.

- `npm ci` installs the locked dependencies.
- `npm run dev` starts the local Next.js development server.
- `npm run lint` runs the configured linter.
- `npm run typecheck` checks TypeScript without emitting JavaScript.
- `npm run build` builds the production application.

## Coding Style & Naming Conventions

Use two-space indentation, `PascalCase` for React components, and `camelCase` for functions and variables. Reuse the UI primitives and semantic CSS variables. Keep browser-dependent editor behavior in client components and validate mutation inputs with Zod.

## Testing Guidelines

Run `npm test` for Vitest (`*.test.ts`) and `npm run test:e2e` for Playwright (`*.e2e.ts`). Cover save retries, entry switching, and revision conflicts when changing autosave. Run the local Supabase access test after changing database or Storage policies. Record the exact checks run.

## Commit & Pull Request Guidelines

Use short, imperative subjects such as `Add diary entry validation`. In PRs, summarize the change, list verification commands and results, link relevant issues, and include screenshots for visible UI changes. Flag any configuration or migration steps.

## Configuration & Privacy

Keep actual environment values in `.env.local` and use fictional diary entries for development and tests. Keep private wallpapers and credentials out of commits. Verify database and storage access with owner, non-owner, and signed-out sessions before shipping access changes.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
