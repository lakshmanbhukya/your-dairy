export type SaveResult = { revision: number } | { error: string } | { conflict: true };
export type SaveStatus =
  | { kind: "saved" | "dirty" | "saving" | "conflict" }
  | { kind: "error"; message: string };

export function createAutosave<T>(
  initialRevision: number,
  save: (draft: T, revision: number) => Promise<SaveResult>,
  notify: (status: SaveStatus) => void,
  debounce = 700,
) {
  let revision = initialRevision;
  let generation = 0;
  let acknowledged = 0;
  let latest: { draft: T; generation: number } | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inFlight: Promise<boolean> | undefined;
  let conflicted = false;
  let status: SaveStatus = { kind: "saved" };

  function updateStatus(next: SaveStatus) {
    if (status.kind === next.kind && (next.kind !== "error" ||
        (status.kind === "error" && status.message === next.message))) return;
    status = next;
    notify(next);
  }

  async function drain() {
    while (latest && latest.generation !== acknowledged) {
      const snapshot = latest;
      updateStatus({ kind: "saving" });
      let result: SaveResult;
      try {
        result = await save(snapshot.draft, revision);
      } catch {
        result = { error: "Connection lost or save interrupted. Your draft is still open." };
      }
      if ("conflict" in result) {
        conflicted = true;
        updateStatus({ kind: "conflict" });
        return false;
      }
      if ("error" in result) {
        updateStatus({ kind: "error", message: result.error });
        return false;
      }
      revision = result.revision;
      acknowledged = snapshot.generation;
    }
    updateStatus({ kind: "saved" });
    return true;
  }

  function flush(): Promise<boolean> {
    clearTimeout(timer);
    if (conflicted) return Promise.resolve(false);
    inFlight ??= drain().finally(() => { inFlight = undefined; });
    return inFlight;
  }

  return {
    stage(draft: T) {
      latest = { draft, generation: ++generation };
      if (conflicted || inFlight) return;
      clearTimeout(timer);
      updateStatus({ kind: "dirty" });
      timer = setTimeout(() => { void flush(); }, debounce);
    },
    flush,
    revision: () => revision,
    draft: () => latest?.draft,
    dirty: () => generation !== acknowledged,
    dispose: () => clearTimeout(timer),
  };
}
