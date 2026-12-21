import { afterEach, describe, expect, it, vi } from "vitest";
import { createAutosave, type SaveResult } from "@/lib/autosave";

afterEach(() => vi.useRealTimers());

describe("entry autosave", () => {
  it("debounces changes and saves only the newest pending edit", async () => {
    vi.useFakeTimers();
    const save = vi.fn(async () => ({ revision: 4 }));
    const notify = vi.fn();
    const autosave = createAutosave<string>(3, save, notify);
    autosave.stage("first");
    await vi.advanceTimersByTimeAsync(400);
    autosave.stage("latest");
    expect(notify).toHaveBeenCalledExactlyOnceWith({ kind: "dirty" });
    await vi.advanceTimersByTimeAsync(699);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledExactlyOnceWith("latest", 3);
    expect(notify).toHaveBeenLastCalledWith({ kind: "saved" });
    expect(autosave.dirty()).toBe(false);
  });

  it("serializes an edit staged during an active save and waits for both revisions", async () => {
    const first = Promise.withResolvers<SaveResult>();
    const second = Promise.withResolvers<SaveResult>();
    const save = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const notify = vi.fn();
    const autosave = createAutosave<string>(7, save, notify);
    autosave.stage("first");
    const leave = autosave.flush();
    autosave.stage("second");
    expect(autosave.flush()).toBe(leave);
    first.resolve({ revision: 8 });
    await Promise.resolve();
    expect(save.mock.calls).toEqual([["first", 7], ["second", 8]]);
    expect(autosave.dirty()).toBe(true);
    expect(notify).not.toHaveBeenCalledWith({ kind: "saved" });
    second.resolve({ revision: 9 });
    await expect(leave).resolves.toBe(true);
    expect(autosave.revision()).toBe(9);
  });

  it("retains the newest draft after failure and retries it using the last known revision", async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ revision: 1 });
    const autosave = createAutosave<string>(0, save, vi.fn());
    autosave.stage("first");
    await expect(autosave.flush()).resolves.toBe(false);
    autosave.stage("retained edit");
    expect(autosave.draft()).toBe("retained edit");
    await expect(autosave.flush()).resolves.toBe(true);
    expect(save).toHaveBeenLastCalledWith("retained edit", 0);
  });

  it("blocks subsequent saves when another session edited the entry", async () => {
    const save = vi.fn(async () => ({ conflict: true as const }));
    const autosave = createAutosave<string>(0, save, vi.fn());
    autosave.stage("draft");
    await expect(autosave.flush()).resolves.toBe(false);
    autosave.stage("more edits");
    await expect(autosave.flush()).resolves.toBe(false);
    expect(save).toHaveBeenCalledTimes(1);
    expect(autosave.draft()).toBe("more edits");
  });
});
