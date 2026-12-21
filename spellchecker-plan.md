# English spelling assistance for Daytrace

Check entry bodies on the device. Accept US and UK spelling, keep ignored words in memory until reload or sign-out, and store only the two enabled-by-default switches in browser preferences.

- Prepare pinned nspell dictionaries and licenses before development and production builds. Load the data in a worker. Keep writing available during loading or failure and offer retry.
- After 300 ms of inactivity, check changed paragraphs. Use temporary ProseMirror decorations for wavy underlines. Offer up to five suggestions by click, tap or keyboard and an option to ignore a word for this session.
- Correct only curated typos after space, punctuation or Enter. Preserve case and formatting. Support immediate Backspace and normal undo. Leave pasted text, existing entries, composition, links, code, identifiers and non-English scripts alone.
- Rank suggestions for each occurrence using local phrase rules. Keep the dictionary cache keyed by spelling and store context hints only on the corresponding word. Offer possible real-word mix-ups for manual review.
- Save only actual edits through the existing revision-checked pipeline. Do not send text to spelling services, persist spelling results or change the document schema.

Verify US and UK spellings, corrections, undo, keyboard and mobile use, settings, failures, entry switching, autosave, retries, conflicts and exports. Run lint, typecheck, unit tests, production build and Playwright.
