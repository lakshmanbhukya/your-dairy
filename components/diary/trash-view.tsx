"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { permanentlyDeleteEntry, restoreEntry } from "@/app/actions/entries";
import type { loadTrash } from "@/lib/diary-data";

type Trash = Awaited<ReturnType<typeof loadTrash>>;
type TrashedEntry = Trash["entries"][number];
const entryDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" });
const movedDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function TrashView({ entries, previous, next }: Trash) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<TrashedEntry>();
  const [working, setWorking] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const busy = working || pending;

  async function change(entry: TrashedEntry, remove: boolean) {
    setWorking(true);
    setError("");
    setStatus("");
    try {
      const result = await (remove ? permanentlyDeleteEntry : restoreEntry)(entry.id, entry.revision);
      if (result.error) setError(result.error);
      else {
        setStatus(remove ? "Entry permanently deleted." : "Entry restored.");
        startTransition(() => {
          if (entries.length === 1 && previous) router.replace(previous);
          else router.refresh();
        });
      }
    } catch {
      setError("The change could not be confirmed. Reload and try again.");
    } finally {
      setWorking(false);
      if (remove) dialog.current?.close();
    }
  }

  return (
    <section className="wallpaper-settings trash-view">
      <h1>Trash</h1>
      <p role="status">{status}</p>
      {error && <p role="alert">{error}</p>}
      {entries.length === 0 && <p>{previous ? "No entries on this page." : "Trash is empty."}</p>}
      {entries.length > 0 && <ul className="trash-entries">
        {entries.map((entry) => <li key={entry.id}>
          <div className="trash-entry-details">
            <h2>{entry.title || "Untitled entry"}</h2>
            <p>Diary date <time dateTime={entry.entry_date}>{entryDate.format(new Date(entry.entry_date))}</time></p>
            {entry.deleted_at && <p>Moved to Trash <time dateTime={entry.deleted_at} suppressHydrationWarning>
              {movedDate.format(new Date(entry.deleted_at))}
            </time></p>}
          </div>
          <div className="workspace-actions">
            <button className="workspace-button" type="button" disabled={busy}
              onClick={() => void change(entry, false)}>Restore</button>
            <button className="workspace-button destructive" type="button" disabled={busy}
              onClick={() => { setSelected(entry); dialog.current?.showModal(); }}>Delete permanently</button>
          </div>
        </li>)}
      </ul>}
      {(previous || next) && <nav className="workspace-actions" aria-label="Trash pages">
        {previous && <Link href={previous} className="workspace-button">Previous page</Link>}
        {next && <Link href={next} className="workspace-button">Next page</Link>}
      </nav>}
      <dialog ref={dialog} className="workspace-dialog" aria-labelledby="permanent-delete-title"
        onCancel={(event) => { if (working) event.preventDefault(); }} onClose={() => setSelected(undefined)}>
        <h2 id="permanent-delete-title">Permanently delete this entry?</h2>
        <p>{selected?.title || "Untitled entry"} will be removed from your diary.</p>
        <form method="dialog">
          <button className="workspace-button" disabled={working} autoFocus>Cancel</button>
          <button type="button" className="workspace-button destructive" disabled={busy || !selected}
            onClick={() => { if (selected) void change(selected, true); }}>Delete permanently</button>
        </form>
      </dialog>
    </section>
  );
}
