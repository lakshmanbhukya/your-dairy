"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { prepareWallpaperUpload, saveWallpaper } from "@/app/actions/wallpaper";
import { fits, isWallpaperSizeAllowed, positions, wallpaperBucket, wallpaperExtension, wallpaperStyle, type Wallpaper } from "@/lib/wallpaper";

async function uploadWallpaper(file: File) {
  const config = getSupabaseConfig();
  const extension = wallpaperExtension(file.type, new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  if (!config || !extension || !isWallpaperSizeAllowed(file.size)) {
    return { error: "Choose a valid JPEG, PNG, or WebP image under 2 MB." };
  }
  const target = await prepareWallpaperUpload(extension);
  if (target.error || !target.path || !target.token) return { error: target.error ?? "The upload could not be prepared." };
  const client = createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error } = await client.storage.from(wallpaperBucket)
    .uploadToSignedUrl(target.path, target.token, file, { contentType: file.type });
  if (error) return { error: "The image could not be uploaded. Try again." };
  return { path: target.path };
}

export function WallpaperSettings({ wallpaper, onSaved }: { wallpaper: Wallpaper; onSaved: () => void }) {
  const [edited, setEdited] = useState<Wallpaper>();
  const draft = edited ?? wallpaper;
  const [selection, setSelection] = useState<{ file: File; url: string }>();
  const file = selection?.file;
  const [removed, setRemoved] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const hasChanges = Boolean(file || removed || draft.overlay !== wallpaper.overlay ||
    draft.fit !== wallpaper.fit || draft.position !== wallpaper.position);

  function editPreview(next: Wallpaper) {
    setEdited(next);
    setSaved("");
  }

  useEffect(() => () => {
    if (selection) URL.revokeObjectURL(selection.url);
  }, [selection]);

  function clearFile() {
    setSelection(undefined);
    if (input.current) input.current.value = "";
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hasChanges || pending) return;
    const form = new FormData(event.currentTarget);
    form.set("operation", removed ? "remove" : file ? "replace" : "keep");
    form.delete("wallpaper");
    setError("");
    setSaved("");
    setPending(true);
    try {
      if (file && !removed) {
        const upload = await uploadWallpaper(file);
        if (!upload.path) {
          setError(upload.error ?? "The image could not be uploaded.");
          return;
        }
        form.set("uploadedPath", upload.path);
      }
      const result = await saveWallpaper(form);
      if (result.error) setError(result.error);
      else {
        setSaved(result.warning ?? "Wallpaper settings saved.");
        clearFile();
        setRemoved(false);
        setEdited(undefined);
        onSaved();
      }
    } catch {
      setError("The wallpaper change could not be confirmed. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="wallpaper-settings">
      <h1>Settings</h1>
      <section aria-labelledby="writing-background-title">
        <h2 id="writing-background-title">Writing background</h2>
        <div className="wallpaper-preview" style={wallpaperStyle({ ...draft, url: removed ? null : selection?.url ?? wallpaper.url })}>
          A quiet place to write.
        </div>
        <form onSubmit={(event) => void submit(event)}>
          <fieldset disabled={pending}>
            <label>Wallpaper image
              <input ref={input} name="wallpaper" type="file" accept="image/jpeg,image/png,image/webp"
                aria-describedby="wallpaper-file-hint" onChange={(event) => {
                const selection = event.target.files?.[0];
                setError("");
                setSaved("");
                if (selection && !isWallpaperSizeAllowed(selection.size)) {
                  clearFile();
                  setError("Choose an image under 2 MB.");
                  return;
                }
                setSelection(selection ? { file: selection, url: URL.createObjectURL(selection) } : undefined);
                setRemoved(false);
              }} />
            </label>
            <span id="wallpaper-file-hint" className="workspace-hint">JPEG, PNG, or WebP. Under 2 MB.</span>
            <div className="wallpaper-overlay">
              <label htmlFor="wallpaper-overlay">Light overlay</label>
              <output htmlFor="wallpaper-overlay">{draft.overlay}%</output>
            </div>
            <input id="wallpaper-overlay" name="overlay" type="range" min="0" max="100" value={draft.overlay}
              aria-valuetext={`${draft.overlay}%`}
              onChange={(event) => editPreview({ ...draft, overlay: Number(event.target.value) })} />
            {draft.overlay < 60 && <p className="workspace-hint">A stronger overlay can improve text contrast.</p>}
            <div className="wallpaper-options">
              <label>Fit
                <select name="fit" value={draft.fit} onChange={(event) =>
                  editPreview({ ...draft, fit: event.target.value as Wallpaper["fit"] })}>
                  {fits.map((fit) => <option key={fit}>{fit}</option>)}
                </select>
              </label>
              <label>Position
                <select name="position" value={draft.position} onChange={(event) =>
                  editPreview({ ...draft, position: event.target.value as Wallpaper["position"] })}>
                  {positions.map((position) => <option key={position}>{position}</option>)}
                </select>
              </label>
            </div>
            <div className="workspace-actions">
              <button className="workspace-button primary" type="submit" disabled={!hasChanges}>
                {pending ? "Saving…" : "Save settings"}
              </button>
              {(wallpaper.hasImage || file) && !removed &&
                <button className="workspace-button" type="button" onClick={() => {
                  clearFile();
                  setRemoved(wallpaper.hasImage);
                  setSaved("");
                }}>Remove wallpaper</button>}
              <button className="workspace-button" type="button" disabled={!hasChanges} onClick={() => {
                setEdited(undefined);
                setRemoved(false);
                clearFile();
                setError("");
                setSaved("");
              }}>Discard changes</button>
            </div>
          </fieldset>
        </form>
        {removed && <p className="workspace-hint" role="status">Save settings to remove your wallpaper.</p>}
        {error && <p role="alert">{error}</p>}
        {saved && <p role="status">{saved}</p>}
      </section>
      <section className="settings-data" aria-labelledby="settings-data-title">
        <h2 id="settings-data-title">Your data</h2>
        <div className="workspace-actions">
          <a className="workspace-button" href="/api/export" download>Export diary (JSON)</a>
          {wallpaper.hasImage && <a className="workspace-button" href="/api/wallpaper" download>Download wallpaper</a>}
        </div>
      </section>
    </section>
  );
}
