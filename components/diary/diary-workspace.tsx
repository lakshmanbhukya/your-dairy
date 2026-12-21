"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import dynamic from "next/dynamic";
import { useClerk } from "@clerk/nextjs";
import { DiaryShell, type EntrySummary } from "./diary-shell";
import type { EntryEditorHandle, OpenEntry } from "./entry-editor";
import { hasPendingDrafts } from "./pending-drafts";
import { ignoredWords } from "./spelling/preferences";
import { useTrashUndo } from "./trash-undo";
import type { loadTrash } from "@/lib/diary-data";
import { createEntry } from "@/app/actions/entries";
import diaryWriting from "@/app/diary-writing.svg";
import { localDiaryDate } from "@/lib/entry-fields";
import { wallpaperStyle, type Wallpaper } from "@/lib/wallpaper";

const EntryEditor = dynamic(() => import("./entry-editor").then(module => module.EntryEditor), {
  loading: () => <p role="status" className="workspace-message">Loading entry…</p>,
});
const WallpaperSettings = dynamic(() => import("./wallpaper-settings").then(module => module.WallpaperSettings));
const TrashView = dynamic(() => import("./trash-view").then(module => module.TrashView));

interface WorkspaceProps {
  entries: EntrySummary[];
  entry?: OpenEntry;
  resumeEntry?: Pick<EntrySummary, "id" | "title">;
  query: string;
  page?: number;
  wallpaper: Wallpaper;
  nextPage?: string;
  previousPage?: string;
  settings?: boolean;
  trash?: Awaited<ReturnType<typeof loadTrash>>;
}

let newlyCreatedEntryId: string | undefined;

export function DiaryWorkspace({ entry, resumeEntry, wallpaper, settings, trash, ...list }: WorkspaceProps) {
  const { signOut } = useClerk();
  const router = useRouter();
  const showUndo = useTrashUndo();
  const editor = useRef<EntryEditorHandle>(null);
  const busy = useRef(false);
  const newEntry = useRef<{ id: string; date: string }>(null);
  const [working, setWorking] = useState(false);
  const [transition, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const emptyDiary = !settings && !trash && !entry && !list.entries.length && !list.query && !list.previousPage;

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
      if (editor.current && !(await editor.current.flush())) return;
      await action();
    } catch {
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
        newlyCreatedEntryId = result.id;
        startTransition(() => router.push(`/entries/${result.id}`));
      }
    });
  }

  return (
    <DiaryShell {...list} activeEntry={entry} hideCreate={emptyDiary} onNavigate={navigate} onCreate={create}
      onRename={() => editor.current?.rename()} onTrash={() => editor.current?.confirmTrash()}
      pending={working || transition} onSignOut={() => void afterSave(() => {
        ignoredWords.clear();
        return signOut({ redirectUrl: "/login" });
      })}>
      {message && <p className="workspace-message" role="alert">{message}</p>}
      {trash ? <TrashView {...trash} /> : settings ? <WallpaperSettings wallpaper={wallpaper} onSaved={() => router.refresh()} /> : (
        <div className="writing-surface">
          {entry ? <EntryEditor key={entry.id} entry={entry} wallpaper={wallpaper} ref={editor} navigationPending={working || transition}
            onReady={() => {
              if (entry.id === newlyCreatedEntryId) {
                newlyCreatedEntryId = undefined;
                document.getElementById("diary-entry-title")?.focus();
              }
            }}
            onTrashed={(trashed) => {
              showUndo(trashed);
              const next = list.entries.find((item) => item.id !== entry.id);
              startTransition(() => router.replace(next ? `/entries/${next.id}` : "/entries"));
            }} /> : (
            <section className="diary-empty" style={wallpaperStyle(wallpaper)}>
              <Image className="diary-empty-illustration" src={diaryWriting}
                alt="A fountain pen writing in an open diary" loading="eager" unoptimized />
              <h1>{emptyDiary || resumeEntry ? "A quiet place to write" : "Choose an entry"}</h1>
              {resumeEntry ? (
                <p className="diary-resume-title">{resumeEntry.title.trim() || "Untitled entry"}</p>
              ) : (
                <p>{list.query ? "Select a matching entry or start a new one." :
                  emptyDiary ? "Your first entry starts here." : "Open an entry or start a new one."}</p>
              )}
              {(emptyDiary || resumeEntry) && (
                <div className="workspace-actions diary-home-actions">
                  {resumeEntry && (
                    <Link className="workspace-button primary" href={`/entries/${resumeEntry.id}`} prefetch={false}
                      onNavigate={(event) => {
                        event.preventDefault();
                        navigate(`/entries/${resumeEntry.id}`);
                      }}>Continue writing</Link>
                  )}
                  <button type="button" className={resumeEntry ? "workspace-button" : "workspace-button primary"}
                    onClick={create} disabled={working || transition}>New entry</button>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </DiaryShell>
  );
}
