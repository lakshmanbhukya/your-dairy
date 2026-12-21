# Daytrace

**A private diary for everyday life.**

Capture the little things you want to remember, pick up where you left off, and make the page feel like your own.

![The Daytrace editor with a floral wallpaper, an entry sidebar, and an “All changes saved” indicator](assets/daytrace-screenshot-framed.svg)

## Make it your diary

- **Write at your own pace.** Give each entry a title and date, format it with the rich-text toolbar, and see when your changes are saved. If a save is interrupted, you can retry or download the draft.
- **Check spelling locally.** Click an underlined word or press `Alt+↓` with the cursor inside it. Choose a suggestion or ignore the word until you reload or sign out. Press Backspace immediately after an automatic fix to undo it. Manage both features in Settings under Writing assistance.
- **Review context clues.** Daytrace uses nearby words to suggest fixes for a few common mix-ups, such as “Dear dairy” and “I should of known.” You choose whether to apply them. Only listed typos such as “resturant” change automatically as you type.
- **Make the page yours.** Choose a built-in wallpaper or upload your own. Adjust the paper texture and overlay, then hide the sidebar with Focus mode when you want more room to write.
- **Find a day again.** Browse entries by month, search titles and text, or use **Continue writing** to reopen your latest edit.
- **Keep a copy.** Download your diary as `daytrace.json` or restore an entry from Trash.

Press `Ctrl/Cmd+S` to save immediately or `Ctrl/Cmd+Shift+F` to toggle Focus mode. `Esc` brings the sidebar back.

## Run Daytrace locally

Daytrace uses Next.js, Tiptap, Clerk, and Supabase. You’ll need Node.js 22 or newer, a Clerk development instance, and a Supabase project.

1. Run `npm ci`.
2. Copy [`.env.example`](.env.example) to `.env.local` and fill in the Clerk and Supabase values. Pair the Clerk development instance with a local or separate development Supabase database.
3. Run `npm run dev` and open the [Daytrace sign-in page](http://localhost:3000/login). You can also [create a development account](http://localhost:3000/sign-up).

Configure the development Clerk issuer in both Supabase's [Clerk integration](https://supabase.com/docs/guides/auth/third-party/clerk) and the development database's `diary_private.clerk_config` row after applying the migrations. Production uses its own issuer. If local sign-in works but New entry fails, check that the Supabase URL and Clerk keys point to the same environment.

