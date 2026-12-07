"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BookOpen } from "lucide-react";
import { DiaryShell } from "./diary-shell";
import { EntryEditor, hasPendingDrafts, type EntryEditorHandle, type OpenEntry } from "./entry-editor";
import { WallpaperSettings } from "./wallpaper-settings";
import { createEntry } from "@/app/actions/entries";
import { signOut } from "@/app/login/actions";
import { localDiaryDate } from "@/lib/entry-validation";
import { wallpaperStyle, type Wallpaper } from "@/lib/wallpaper";

interface WorkspaceProps {
  entries: { id: string; title: string; entry_date: string; content_text: string }[];
  entry?: OpenEntry;
  query: string;
  page?: number;
  wallpaper: Wallpaper;
  nextPage?: string;
  previousPage?: string;
  settings?: boolean;
}

export function DiaryWorkspace({ entry, wallpaper, settings, ...list }: WorkspaceProps) {
  const router = useRouter();
  const editor = useRef<EntryEditorHandle>(null);
  const busy = useRef(false);
  const newEntry = useRef<{ id: string; date: string }>(null);
  const [working, setWorking] = useState(false);
  const [transition, startTransition] = useTransition();
  const [message, setMessage] = useState("");

  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (hasPendingDrafts()) {
        event.preventDefault();
        event.returnValue = "";
      }
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  useEffect(() => {
    if (!wallpaper.url) return;
    const expires = Date.now() + 50 * 60 * 1000;
    const timer = window.setTimeout(() => router.refresh(), 50 * 60 * 1000);
    function refreshOnReturn() {
      if (!document.hidden && Date.now() >= expires) router.refresh();
    }
    document.addEventListener("visibilitychange", refreshOnReturn);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refreshOnReturn);
    };
  }, [router, wallpaper.url]);

  async function afterSave(action: () => void | Promise<void>) {
    if (busy.current || transition) return;
    busy.current = true;
    setWorking(true);
    setMessage("");
    try {
      if (editor.current && !(await editor.current.flush())) {
        setMessage("Resolve the unsaved changes before leaving this entry.");
        return;
      }
      await action();
    } catch (error) {
      // Server redirects, including sign out, are handled by Next's action router.
      if (typeof error === "object" && error && "digest" in error &&
        String(error.digest).startsWith("NEXT_REDIRECT")) throw error;
      setMessage("The request could not be completed. Try again.");
    } finally {
      busy.current = false;
      setWorking(false);
    }
  }

  function navigate(href: string) {
    void afterSave(() => startTransition(() => router.push(href)));
  }

  function create() {
    void afterSave(async () => {
      newEntry.current ??= { id: crypto.randomUUID(), date: localDiaryDate() };
      const result = await createEntry(newEntry.current.id, newEntry.current.date);
      if (result.error) setMessage(result.error);
      else {
        newEntry.current = null;
        startTransition(() => router.push(`/entries/${result.id}`));
      }
    });
  }

  return (
    <DiaryShell {...list} activeId={entry?.id} onNavigate={navigate} onCreate={create}
      pending={working || transition} onSignOut={() => void afterSave(signOut)}>
      {message && <p className="workspace-message" role="alert">{message}</p>}
      {settings ? <WallpaperSettings wallpaper={wallpaper} onSaved={() => router.refresh()} /> : (
        <div className="writing-surface" style={wallpaperStyle(wallpaper)}>
          {entry ? <EntryEditor key={entry.id} entry={entry} ref={editor} navigationPending={working || transition}
            onDeleted={() => {
              const next = list.entries.find((item) => item.id !== entry.id);
              router.replace(next ? `/entries/${next.id}` : "/entries");
              router.refresh();
            }} /> : (
            <section className="diary-empty">
              <BookOpen size={32} aria-hidden="true" />
              <h1>{list.entries.length || list.query ? "Choose an entry" : "A quiet place to write"}</h1>
              <p>{list.query ? "Select a matching entry or start a new one." :
                list.entries.length ? "Open an entry or start a new one." : "Your first entry starts here."}</p>
              <button type="button" className="workspace-button primary" onClick={create}
                disabled={working || transition}>New entry</button>
            </section>
          )}
        </div>
      )}
    </DiaryShell>
  );
}
