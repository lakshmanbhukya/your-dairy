# My Diary — UI, Color Palette & Animation Improvements

## Goal Description
Elevate the visual polish, color harmony, tactile paper feel, and motion design of **My Diary** in step-by-step phases while preserving its calm, distraction-free writing focus, accessibility (`prefers-reduced-motion`, keyboard navigation, WCAG AA contrast), and existing E2E/unit test contracts.

### Visual Audit Summary
1. **Fragmented Color Palette**: `:root` in [`app/globals.css`](app/globals.css) uses cool-linen & olive-green (`#faf9f8`, `#f5f4f2`, `#647650`), while `.diary-shell` overrides it with warm parchment & terracotta (`#f8eee6`, `#f2e3d9`, `#864537`, `#fffaee`). As a result, `/login`, `/sign-up`, [`app/(diary)/loading.tsx`](app/(diary)/loading.tsx), and [`app/(diary)/error.tsx`](app/(diary)/error.tsx) clash with the diary workspace and [`app/icon.svg`](app/icon.svg).
2. **Broken Viewport Height on Loading & Error Screens**: `.diary-empty` in [`app/workspace.css`](app/workspace.css) has `min-height: 15rem`, causing standalone routes (`loading.tsx`, `error.tsx`) to paint only the top band in `--paper` and leave the rest of the viewport in `--background`.
3. **Abrupt State Changes**: Buttons, dialogs (`workspace-dialog`, `quick-appearance`), the mobile drawer (`diary-drawer`), entry action menus, mobile format options, and toast notices snap open/closed without transitions.
4. **Surface & Hierarchy Polish**: `.editor-paper`, active sidebar entries, month headers, and settings cards can feel more tactile and editorial with layered warm shadows, refined typography, and thin scrollbars.

---

## Phase 1: Unified Color Palette & Auth / Loading / Error Alignment

### Changes
1. **[MODIFY] [`app/globals.css`](app/globals.css)**
   - Unify `:root` and `.diary-shell` onto a calmer **Warm Alabaster & Terracotta Ink** palette:
     ```css
     :root {
       --background: #f7f1ea;
       --sidebar: #f1e8df;
       --surface: #fffaf3;
       --foreground: #33241f;
       --editor-foreground: #2e211c;
       --paper: #fffdf7;
       --paper-rule: #eadfd2;
       --muted-foreground: #6e5a51;
       --border: #e3d3c5;
       --primary: #864537;
       --primary-hover: #71382c;
       --primary-foreground: #fffdf9;
       --accent: #efe0d4;
       --accent-foreground: #5e3127;
       --ring: #965243;
       --destructive: #b43c3c;
       --shadow-color: 68 38 26;
       --radius: 10px;
       --ease-out-calm: cubic-bezier(0.22, 1, 0.36, 1);
     }
     ```
   - Remove redundant color overrides from `.diary-shell` (keep layout variables such as `--diary-sidebar-width`).

2. **[MODIFY] [`app/workspace.css`](app/workspace.css) & [`app/(diary)/loading.tsx`](app/(diary)/loading.tsx)**
   - Ensure standalone `main.diary-empty` (outside `.diary-shell`) spans `min-height: 100dvh` so `loading.tsx` and `error.tsx` fill the entire viewport cleanly.
   - Add a subtle pulsing book/quill indicator in [`app/(diary)/loading.tsx`](app/(diary)/loading.tsx) while preserving `role="status"` and `aria-busy="true"`.

3. **[MODIFY] [`components/auth-screen.module.css`](components/auth-screen.module.css)**
   - Add a subtle radial parchment backdrop (`radial-gradient(circle at 50% 35%, var(--paper) 0%, var(--sidebar) 78%)`) on `.page`.
   - Update `.card` shadow to use `rgb(var(--shadow-color) / 10%)`.

### Checkpoint 1 — Browser Visual Check
- **Screens to capture & inspect**:
  - `/login` (desktop `1440×900` and mobile `390×844`)
  - `/sign-up` (desktop `1440×900`)
  - Loading state & Error state (`loading.tsx` / `error.tsx`)
- **Visual acceptance criteria**:
  - Auth buttons, links, and focus rings use the warm terracotta `#864537` palette matching `icon.svg`.
  - Loading and error screens fill `100dvh` uniformly with no split-tone background.
  - Text contrast on `--background`, `--sidebar`, and `--surface` remains crisp and legible.

---

## Phase 2: Sidebar, Navigation & Tactile Paper Polish

### Changes
1. **[MODIFY] [`app/globals.css`](app/globals.css)**
   - **Month headers (`.diary-entry-month`)**: Refine to tracked uppercase micro-typography (`font-size: 0.72rem; letter-spacing: 0.06em; text-transform: uppercase;`).
   - **Active entry card (`.diary-entry-list a[aria-current="page"]`)**: Add a subtle warm `box-shadow` and a `3px` `--primary` left accent indicator so the active entry stands out clearly.
   - **Scrollbars**: Apply `scrollbar-width: thin; scrollbar-color: var(--border) transparent;` on `.diary-entry-list` and `.diary-workspace`.

2. **[MODIFY] [`app/workspace.css`](app/workspace.css)**
   - **Tactile writing sheet (`.editor-paper`)**: Upgrade shadow to layered warm elevation:
     ```css
     box-shadow:
       0 1px 2px rgb(var(--shadow-color) / 4%),
       0 10px 28px rgb(var(--shadow-color) / 7%);
     ```
   - **Settings & Trash surfaces**: Add subtle active tab elevation on `.appearance-tabs button[aria-selected="true"]` and border highlight on `.trash-entries li:hover`.

### Checkpoint 2 — Browser Visual Check
- **Screens to capture & inspect**:
  - `/entries/[id]` (desktop `1440×900` and mobile `390×844`)
  - `/settings` (Wallpapers tab and Paper textures tab)
  - `/trash` (with trashed entries)
- **Visual acceptance criteria**:
  - Active sidebar entry has clear visual hierarchy without crowding the title/menu button.
  - Writing sheet feels grounded on the warm desk background with balanced margins on desktop and edge-to-edge fit on mobile.
  - Settings tabs, swatches, and trash cards align cleanly with no overflow or clipping.

---

## Phase 3: Smooth Animations, Dialog Transitions & Micro-interactions

### Changes
1. **[MODIFY] [`app/globals.css`](app/globals.css) & [`app/workspace.css`](app/workspace.css)**
   - **Interactive controls**: Add `160ms var(--ease-out-calm)` transitions for `background-color`, `border-color`, `color`, `box-shadow`, and `transform` (subtle `scale(0.985)` on `:active`) for `.ui-button`, `.workspace-button`, `.diary-nav a`, `.diary-entry-list a`, `.editor-tool-group button`, and `.editor-appearance`.
   - **Native `<dialog>` & Drawer (`@starting-style`)**:
     - Animate `dialog.workspace-dialog`, `dialog.quick-appearance`, and `dialog.diary-drawer` using `@starting-style` + `transition-behavior: allow-discrete` (`opacity`, `transform` slide/scale, and `::backdrop` fade).
   - **Menus, Format Drawer & Toasts**:
     - Animate `details.diary-entry-actions[open] > div` with a subtle `fadeSlideDown` keyframe.
     - Smoothly rotate `.editor-format-toggle::after` chevron and animate `.editor-format-options[data-expanded="true"]` on mobile.
     - Animate `.trash-notice` with a `toastSlideUp` keyframe.
   - **Settings Swatches & Save Status**:
     - Add subtle hover lift (`translateY(-2px)` + soft shadow) on `.appearance-choice`.
     - Add a gentle pulse on `.editor-save-status[data-status="saving"] svg` and a subtle pop on `saved`.
   - **Auth entrance**: Add a gentle fade-in on `.content` in [`components/auth-screen.module.css`](components/auth-screen.module.css).
   - **Reduced motion**: Wrap transform/keyframe animations with `@media (prefers-reduced-motion: reduce)` so reduced-motion users get instant transitions.

### Checkpoint 3 — Browser Visual Check & Final Verification
- **Interactive browser checks**:
  - Test focus mode toggle (`Ctrl/Cmd + Shift + F`), mobile drawer slide-in/out, Quick Appearance modal & mobile bottom-sheet, entry action dropdown, and Trash undo toast.
  - Emulate `prefers-reduced-motion: reduce` in Playwright/DevTools to verify zero-motion fallback.
- **Automated verification**:
  - `npm run lint`
  - `npm run typecheck`
  - `npm test`
  - `npm run build`
