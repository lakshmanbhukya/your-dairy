"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { restoreEntry } from "@/app/actions/entries";

type TrashedEntry = { id: string; revision: number };
const TrashUndoContext = createContext<(entry: TrashedEntry) => void>(() => {});

export function useTrashUndo() {
  return useContext(TrashUndoContext);
}

export function TrashUndoProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<TrashedEntry[]>([]);
  return (
    <TrashUndoContext.Provider value={(entry) => setEntries((items) => [...items.filter((item) => item.id !== entry.id), entry])}>
      {children}
      {entries.length > 0 && <div className="trash-notices">
        {entries.map((entry) => <TrashNotice key={`${entry.id}:${entry.revision}`} entry={entry}
          onDismiss={() => setEntries((items) => items.filter((item) => item !== entry))} />)}
      </div>}
    </TrashUndoContext.Provider>
  );
}

function TrashNotice({ entry, onDismiss }: { entry: TrashedEntry; onDismiss: () => void }) {
  const router = useRouter();
  const [expires] = useState(() => Date.now() + 10_000);
  const [expired, setExpired] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setExpired(true), Math.max(0, expires - Date.now()));
    return () => window.clearTimeout(timer);
  }, [expires]);

  useEffect(() => {
    if (expired && !restoring && !error) onDismiss();
  }, [expired, restoring, error, onDismiss]);

  async function undo() {
    if (Date.now() >= expires) return;
    setError(false);
    setRestoring(true);
    try {
      const result = await restoreEntry(entry.id, entry.revision);
      if (result.error) setError(true);
      else {
        router.refresh();
        onDismiss();
      }
    } catch {
      setError(true);
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div className="trash-notice">
      {error ? <span role="alert">Could not confirm Undo. Check Trash to restore the entry.</span> :
        <span role="status">Entry moved to Trash.</span>}
      {!expired && <button className="workspace-button" type="button" disabled={restoring}
        onClick={() => void undo()}>{restoring ? "Restoring…" : "Undo"}</button>}
      {error && <button className="workspace-button" type="button" onClick={onDismiss}>Dismiss</button>}
    </div>
  );
}
