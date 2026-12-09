"use client";

import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FileText,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
} from "react";

import { Button } from "@/components/ui/button";

type EntrySummary = {
  id: string;
  title: string;
  entry_date: string;
  content_text: string;
};

type DiaryShellProps = {
  entries: EntrySummary[];
  activeEntry?: Pick<EntrySummary, "id" | "title" | "entry_date">;
  query: string;
  page?: number;
  nextPage?: string;
  previousPage?: string;
  children: ReactNode;
  onNavigate: (href: string) => void;
  onCreate: () => void;
  pending?: boolean;
  onSignOut: () => void;
  hideCreate: boolean;
};

const focusModeKey = "my-diary-focus-mode";
let focusModeFallback = false;

function readFocusMode() {
  try {
    return window.localStorage.getItem(focusModeKey) === "true";
  } catch {
    return focusModeFallback;
  }
}

function writeFocusMode(enabled: boolean) {
  focusModeFallback = enabled;
  try {
    window.localStorage.setItem(focusModeKey, String(enabled));
  } catch {
    // The current tab can still use focus mode while storage is unavailable.
  }
  window.dispatchEvent(new Event(focusModeKey));
}

function subscribeToFocusMode(onChange: () => void) {
  window.addEventListener(focusModeKey, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(focusModeKey, onChange);
    window.removeEventListener("storage", onChange);
  };
}

const entryDateFormatter = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
});

const monthFormatter = new Intl.DateTimeFormat("en", {
  month: "long", year: "numeric", timeZone: "UTC",
});

function entryHref(path: string, query: string, page?: number) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (page && page > 1) params.set("page", String(page));
  return params.size ? `${path}?${params}` : path;
}

export function DiaryShell({
  entries,
  activeEntry,
  query,
  page,
  nextPage,
  previousPage,
  children,
  onNavigate,
  onCreate,
  pending,
  onSignOut,
  hideCreate,
}: DiaryShellProps) {
  const pathname = usePathname();
  const settingsActive = pathname === "/settings";
  const [search, setSearch] = useState({ source: query, text: query, edited: false });
  const searchTerm = search.text.trim();
  if (search.source !== query) {
    setSearch({
      source: query,
      text: search.edited ? search.text : query,
      edited: search.edited && searchTerm !== query,
    });
  }
  const drawer = useRef<HTMLDialogElement>(null);
  const sidebar = useRef<HTMLDivElement>(null);
  const revealPanels = useRef<HTMLButtonElement>(null);
  const collapsePanels = useRef<HTMLButtonElement>(null);
  const showDrawer = useRef<HTMLButtonElement>(null);
  const lastSearch = useRef("");
  const focusMode = useSyncExternalStore(subscribeToFocusMode, readFocusMode, () => false);
  const activeId = activeEntry?.id;
  const visibleEntries = activeEntry && !entries.some(({ id }) => id === activeEntry.id)
    ? [...entries, { ...activeEntry, content_text: "" }].sort((a, b) => b.entry_date.localeCompare(a.entry_date))
    : entries;
  const months = Map.groupBy(visibleEntries, ({ entry_date }) => entry_date.slice(0, 7));
  const listMessage = query ? "No entries match your search."
    : page && page > 1 ? "No entries on this page." : "No entries yet.";

  function revealSelection(panel: HTMLElement | null) {
    panel?.querySelector('.diary-entry-list a[aria-current="page"]')
      ?.scrollIntoView({ block: "nearest" });
  }

  useEffect(() => {
    if (!focusMode) revealSelection(drawer.current?.open ? drawer.current : sidebar.current);
  }, [activeId, activeEntry?.entry_date, focusMode, page, query]);

  const runSearch = useEffectEvent((term: string) => {
    const href = entryHref(pathname, term);
    if (lastSearch.current === href) return;
    lastSearch.current = href;
    onNavigate(href);
  });

  useEffect(() => {
    if (settingsActive || pending || !search.edited || searchTerm === query) return;
    const timer = window.setTimeout(() => runSearch(searchTerm), 300);
    return () => window.clearTimeout(timer);
  }, [pathname, pending, query, search.edited, searchTerm, settingsActive]);

  function closeDrawer() {
    drawer.current?.close();
  }

  const toggleFocusMode = useCallback((enabled: boolean) => {
    drawer.current?.close();
    writeFocusMode(enabled);
    window.requestAnimationFrame(() => {
      const desktop = window.matchMedia("(min-width: 861px)").matches;
      (enabled ? revealPanels : desktop ? collapsePanels : showDrawer).current?.focus();
    });
  }, []);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 861px)");
    function closeOnDesktop() {
      if (desktop.matches) drawer.current?.close();
    }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented) return;
      if (event.key === "Escape" && focusMode && !document.querySelector("dialog[open]")) {
        toggleFocusMode(false);
      }
      if (
        (event.ctrlKey || event.metaKey) &&
        event.shiftKey &&
        event.key.toLowerCase() === "f" &&
        !event.repeat
      ) {
        event.preventDefault();
        toggleFocusMode(!focusMode);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [focusMode, toggleFocusMode]);

  function followLink(event: MouseEvent<HTMLAnchorElement>, closeOnNavigate = true) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (closeOnNavigate) closeDrawer();
    const { pathname: targetPath, search } = event.currentTarget;
    setSearch({ source: query, text: query, edited: false });
    onNavigate(`${targetPath}${search}`);
  }

  function searchEntries(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setSearch({ source: query, text: searchTerm, edited: false });
    onNavigate(entryHref(settingsActive ? "/entries" : pathname, searchTerm));
  }

  function clearSearch(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const searchInput = event.currentTarget.closest("aside")?.querySelector<HTMLInputElement>('input[name="q"]');
    followLink(event, false);
    searchInput?.focus();
  }

  function pageHref(href: string) {
    return activeId ? href.replace(/^\/entries\?/, `/entries/${activeId}?`) : href;
  }

  function renderSidebar(mobile: boolean) {
    return (
      <aside className="diary-sidebar" aria-label="Diary navigation">
        <div className="diary-brand">
          <Link className="diary-brand-link" href="/entries" prefetch={false} onClick={(event) => followLink(event)}>
            <span className="diary-brand-icon"><BookOpen size={19} aria-hidden="true" /></span>
            <span>My Diary</span>
          </Link>
          {mobile ? (
            <Button variant="ghost" size="icon" aria-label="Close diary navigation" onClick={closeDrawer}>
              <X size={18} aria-hidden="true" />
            </Button>
          ) : (
            <Button
              ref={collapsePanels}
              className="diary-collapse"
              variant="ghost"
              size="icon"
              aria-label="Enter focus mode"
              aria-keyshortcuts="Control+Shift+F Meta+Shift+F"
              title="Enter focus mode (Ctrl or ⌘ + Shift + F)"
              onClick={() => toggleFocusMode(true)}
            >
              <PanelLeftClose size={18} aria-hidden="true" />
            </Button>
          )}
        </div>
        {!hideCreate && <Button
          className="diary-new-entry"
          onClick={() => { closeDrawer(); onCreate(); }}
          disabled={pending}
        >
          <Plus size={19} aria-hidden="true" />
          New entry
        </Button>}
        <nav className="diary-nav" aria-label="Diary">
          <Link
            href="/entries"
            prefetch={false}
            aria-current={settingsActive ? undefined : "page"}
            onClick={(event) => followLink(event)}
          >
            <FileText size={18} aria-hidden="true" />
            All entries
          </Link>
          <Link
            href="/settings"
            prefetch={false}
            aria-current={settingsActive ? "page" : undefined}
            onClick={(event) => followLink(event)}
          >
            <Settings size={18} aria-hidden="true" />
            Settings
          </Link>
        </nav>
        <form className="diary-search" action="/entries" onSubmit={searchEntries}>
          <button className="diary-search-submit" type="submit" aria-label="Search">
            <Search size={18} aria-hidden="true" />
          </button>
          <input
            aria-label="Search entries"
            type="search"
            name="q"
            value={search.text}
            onChange={(event) => {
              lastSearch.current = "";
              setSearch({ source: query, text: event.currentTarget.value, edited: true });
            }}
            placeholder="Search entries…"
            maxLength={100}
          />
          {query && entries.length > 0 && (
            <Link href={settingsActive ? "/entries" : pathname} prefetch={false} aria-label="Clear search"
              onClick={clearSearch}>
              <X size={16} aria-hidden="true" />
            </Link>
          )}
        </form>
        <div className="diary-entry-list" aria-label="Entry list" role="region">
          {!entries.length && (query || !activeId || page && page > 1) && (
            <div className="diary-list-empty">
              <p role="status">{listMessage}</p>
              {query && <Link className="workspace-button" href={settingsActive ? "/entries" : pathname}
                prefetch={false} onClick={clearSearch}>Clear search</Link>}
            </div>
          )}
          {Array.from(months, ([month, monthEntries]) => (
            <section key={month}>
              <h2 className="diary-entry-month">{monthFormatter.format(new Date(`${month}-01`))}</h2>
              <ul>
                {monthEntries.map((entry) => (
                  <li key={entry.id}>
                    <Link
                      href={entryHref(`/entries/${entry.id}`, query, page)}
                      prefetch={false}
                      aria-current={activeId === entry.id ? "page" : undefined}
                      onClick={(event) => followLink(event)}
                    >
                      <span className="diary-entry-title">{entry.title.trim() || "Untitled"}</span>
                      <time dateTime={entry.entry_date}>{entryDateFormatter.format(new Date(entry.entry_date))}</time>
                      {entry.content_text.trim() && (
                        <span className="diary-entry-preview">{entry.content_text.trim()}</span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        {(previousPage || nextPage) && (
          <nav className="diary-pagination" aria-label="Entry pages">
            {previousPage && (
              <Link href={pageHref(previousPage)} prefetch={false} onClick={(event) => followLink(event, false)}>
                <ChevronLeft size={16} aria-hidden="true" /> Previous
              </Link>
            )}
            {nextPage && (
              <Link href={pageHref(nextPage)} prefetch={false} onClick={(event) => followLink(event, false)}>
                Next <ChevronRight size={16} aria-hidden="true" />
              </Link>
            )}
          </nav>
        )}
        <Button className="diary-sign-out" variant="ghost" disabled={pending}
          onClick={() => { closeDrawer(); onSignOut(); }}>
          <LogOut size={18} aria-hidden="true" /> Sign out
        </Button>
      </aside>
    );
  }

  return (
    <div className="diary-shell" data-focus-mode={focusMode}>
      <div ref={sidebar} className="diary-desktop-sidebar" hidden={focusMode}>
        {renderSidebar(false)}
      </div>

      <main className="diary-workspace">
        <div className="diary-workspace-tools">
          {focusMode ? (
            <Button ref={revealPanels} variant="outline" onClick={() => toggleFocusMode(false)}>
              <PanelLeftOpen size={17} aria-hidden="true" /> Exit focus mode
            </Button>
          ) : (
            <>
              <Button ref={showDrawer} variant="outline" onClick={() => {
                drawer.current?.showModal();
                revealSelection(drawer.current);
              }}>
                <PanelLeftOpen size={17} aria-hidden="true" /> Entries
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Enter focus mode"
                title="Enter focus mode"
                onClick={() => toggleFocusMode(true)}
              >
                <PanelLeftClose size={18} aria-hidden="true" />
              </Button>
            </>
          )}
        </div>
        {children}
      </main>

      <dialog
        ref={drawer}
        className="diary-drawer"
        aria-label="Diary and entries"
        onClick={(event) => { if (event.target === event.currentTarget) closeDrawer(); }}
      >
        {renderSidebar(true)}
      </dialog>
    </div>
  );
}
