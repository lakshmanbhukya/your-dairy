"use client";

import {
  ChevronLeft,
  ChevronRight,
  EllipsisVertical,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Search,
  Settings,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";

import { Button } from "@/components/ui/button";

export type EntrySummary = {
  id: string;
  title: string;
  entry_date: string;
};

type DiaryShellProps = {
  entries: EntrySummary[];
  activeEntry?: EntrySummary;
  query: string;
  page?: number;
  nextPage?: string;
  previousPage?: string;
  children: ReactNode;
  onNavigate: (href: string) => void;
  onCreate: () => void;
  onRename: () => void;
  onTrash: () => void;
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

function dismissOnBlur(event: FocusEvent<HTMLDetailsElement>) {
  if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
}

function dismissOnEscape(event: ReactKeyboardEvent<HTMLDetailsElement>) {
  if (event.key !== "Escape" || !event.currentTarget.open) return;
  event.preventDefault();
  event.currentTarget.open = false;
  event.currentTarget.querySelector("summary")?.focus();
}

function closeProfile(item: HTMLElement) {
  const profile = item.closest("details");
  if (!profile) return;
  profile.open = false;
  if (!profile.closest("dialog")) profile.querySelector("summary")?.focus();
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
  onRename,
  onTrash,
  pending,
  onSignOut,
  hideCreate,
}: DiaryShellProps) {
  const pathname = usePathname();
  const settingsActive = pathname === "/settings";
  const trashActive = pathname === "/trash";
  const outsideEntries = settingsActive || trashActive;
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
    ? [...entries, activeEntry].sort((a, b) => b.entry_date.localeCompare(a.entry_date))
    : entries;
  const months = Map.groupBy(visibleEntries, ({ entry_date }) => entry_date.slice(0, 7));
  const monthListId = useId();
  const newestMonth = months.keys().next().value;
  const activeMonth = activeEntry?.entry_date.slice(0, 7);
  const [monthDisclosure, setMonthDisclosure] = useState({ query, activeMonth, expanded: new Map<string, boolean>() });
  if (monthDisclosure.query !== query || monthDisclosure.activeMonth !== activeMonth) {
    const expanded = new Map(monthDisclosure.query === query ? monthDisclosure.expanded : undefined);
    if (activeMonth !== monthDisclosure.activeMonth && activeMonth) expanded.delete(activeMonth);
    setMonthDisclosure({ query, activeMonth, expanded });
  }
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
    if (outsideEntries || pending || !search.edited || searchTerm === query) return;
    const timer = window.setTimeout(() => runSearch(searchTerm), 300);
    return () => window.clearTimeout(timer);
  }, [pathname, pending, query, search.edited, searchTerm, outsideEntries]);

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

  function followProfileLink(event: MouseEvent<HTMLAnchorElement>) {
    followLink(event);
    if (event.defaultPrevented) closeProfile(event.currentTarget);
  }

  function searchEntries(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setSearch({ source: query, text: searchTerm, edited: false });
    onNavigate(entryHref(outsideEntries ? "/entries" : pathname, searchTerm));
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
            <Image src="/icon.svg" width={48} height={48} alt="" unoptimized />
            <span>Daytrace</span>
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
            <Link href={outsideEntries ? "/entries" : pathname} prefetch={false} aria-label="Clear search"
              onClick={clearSearch}>
              <X size={16} aria-hidden="true" />
            </Link>
          )}
        </form>
        <hr className="diary-entry-divider" />
        <div className="diary-entry-list" aria-label="Entry list" role="region">
          {!entries.length && (query || !activeId || page && page > 1) && (
            <div className="diary-list-empty">
              <p role="status">{listMessage}</p>
              {query && <Link className="workspace-button" href={outsideEntries ? "/entries" : pathname}
                prefetch={false} onClick={clearSearch}>Clear search</Link>}
            </div>
          )}
          {Array.from(months, ([month, monthEntries]) => {
            const collapsible = months.size > 1;
            const expanded = !collapsible || (monthDisclosure.expanded.get(month)
              ?? (Boolean(query) || month === newestMonth || month === activeMonth));
            const label = monthFormatter.format(new Date(`${month}-01`));
            const listId = `${monthListId}-${mobile ? "mobile" : "desktop"}-${month}`;
            return <section key={month}>
              <h2 className="diary-entry-month">
                {collapsible ? (
                  <button type="button" aria-expanded={expanded} aria-controls={listId} onClick={() => {
                    setMonthDisclosure((current) => ({
                      ...current,
                      expanded: new Map(current.expanded).set(month, !expanded),
                    }));
                  }}>
                    {label}
                    <ChevronRight size={15} aria-hidden="true" />
                  </button>
                ) : <span>{label}</span>}
              </h2>
              <ul id={listId} hidden={!expanded}>
                {monthEntries.map((entry) => (
                  <li key={entry.id} className={activeId === entry.id ? "diary-entry-active" : undefined}>
                    <Link
                      href={entryHref(`/entries/${entry.id}`, query, page)}
                      prefetch={false}
                      aria-current={activeId === entry.id ? "page" : undefined}
                      onClick={(event) => followLink(event)}
                    >
                      <span className="diary-entry-title">{entry.title.trim() || "Untitled"}</span>
                      <time dateTime={entry.entry_date}>{entryDateFormatter.format(new Date(entry.entry_date))}</time>
                    </Link>
                    {activeId === entry.id && (
                      <details className="diary-entry-actions" onBlur={dismissOnBlur} onKeyDown={dismissOnEscape}>
                        <summary aria-label="Entry menu" title="Entry menu">
                          <EllipsisVertical size={18} aria-hidden="true" />
                        </summary>
                        <div>
                          <button type="button" disabled={pending} onClick={(event) => {
                            const menu = event.currentTarget.closest("details");
                            if (menu) menu.open = false;
                            closeDrawer();
                            onRename();
                          }}><Pencil size={15} aria-hidden="true" /> Rename entry</button>
                          <button type="button" disabled={pending} onClick={(event) => {
                            const menu = event.currentTarget.closest("details");
                            if (menu) menu.open = false;
                            if (mobile) closeDrawer();
                            else menu?.querySelector("summary")?.focus();
                            onTrash();
                          }}><Trash2 size={15} aria-hidden="true" /> Move to Trash</button>
                        </div>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            </section>;
          })}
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
        <details className="diary-profile" onBlur={dismissOnBlur} onKeyDown={dismissOnEscape}>
          <summary aria-label="Profile menu" title="Profile menu">
            <UserRound size={19} aria-hidden="true" />
          </summary>
          <div>
            <Link href="/settings" prefetch={false} aria-current={settingsActive ? "page" : undefined}
              onClick={followProfileLink}>
              <Settings size={16} aria-hidden="true" /> Settings
            </Link>
            <Link href="/trash" prefetch={false} aria-current={trashActive ? "page" : undefined}
              onClick={followProfileLink}>
              <Trash2 size={16} aria-hidden="true" /> Trash
            </Link>
            <button type="button" disabled={pending} onClick={(event) => {
              closeProfile(event.currentTarget);
              closeDrawer();
              onSignOut();
            }}>
              <LogOut size={16} aria-hidden="true" /> Sign out
            </button>
          </div>
        </details>
      </aside>
    );
  }

  return (
    <div className="diary-shell" data-focus-mode={focusMode}>
      <div ref={sidebar} className="diary-desktop-sidebar" hidden={focusMode}>
        {renderSidebar(false)}
      </div>

      <main className="diary-workspace">
        {focusMode ? (
          <Button ref={revealPanels} className="diary-exit-focus" variant="primary" size="icon"
            aria-label="Exit focus mode" title="Exit focus mode (Esc)" onClick={() => toggleFocusMode(false)}>
            <X size={16} aria-hidden="true" />
          </Button>
        ) : (
          <div className="diary-workspace-tools">
            <Button ref={showDrawer} variant="outline" onClick={() => {
              drawer.current?.showModal();
              revealSelection(drawer.current);
            }}>
              <PanelLeftOpen size={17} aria-hidden="true" /> Entries
            </Button>
            <Button variant="ghost" size="icon" aria-label="Enter focus mode" title="Enter focus mode"
              onClick={() => toggleFocusMode(true)}>
              <PanelLeftClose size={18} aria-hidden="true" />
            </Button>
          </div>
        )}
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
