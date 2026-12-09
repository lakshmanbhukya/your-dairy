"use client";

import { useState, type FormEvent, type RefObject } from "react";
import { saveWallpaper } from "@/app/actions/wallpaper";
import { builtInWallpapers, paperTextures, textureLabels, type Wallpaper } from "@/lib/wallpaper";

export function QuickAppearance({ dialog, draft, onPreview, onClose, onApplied }: {
  dialog: RefObject<HTMLDialogElement | null>;
  draft: Wallpaper;
  onPreview: (next: Wallpaper) => void;
  onClose: () => void;
  onApplied: (next: Wallpaper) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const form = new FormData();
    for (const key of ["source", "texture", "overlay", "fit", "position"] as const) {
      form.set(key, String(draft[key]));
    }
    form.set("operation", "keep");
    try {
      const result = await saveWallpaper(form);
      if (result.error) setError(result.error);
      else {
        onApplied(draft);
        dialog.current?.close();
      }
    } catch {
      setError("The appearance change could not be confirmed. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog ref={dialog} className="workspace-dialog quick-appearance" aria-labelledby="quick-appearance-title"
      onCancel={(event) => { if (saving) event.preventDefault(); }}
      onClose={() => { setError(""); onClose(); }}>
      <h2 id="quick-appearance-title">Notebook appearance</h2>
      <form onSubmit={(event) => void apply(event)}>
        <fieldset disabled={saving}>
          <legend className="sr-only">Appearance options</legend>
          <label>Wallpaper
            <select autoFocus value={draft.source}
              onChange={(event) => onPreview({ ...draft, source: event.target.value as Wallpaper["source"] })}>
              <option value="none">No wallpaper</option>
              {Object.entries(builtInWallpapers).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
              {draft.hasImage && <option value="custom">My upload</option>}
            </select>
          </label>
          <label>Paper texture
            <select value={draft.texture}
              onChange={(event) => onPreview({ ...draft, texture: event.target.value as Wallpaper["texture"] })}>
              {paperTextures.map((texture) => <option key={texture} value={texture}>{textureLabels[texture]}</option>)}
            </select>
          </label>
          <label>
            <span className="wallpaper-overlay">Light overlay <span>{draft.overlay}%</span></span>
            <input type="range" min="0" max="100" value={draft.overlay} disabled={draft.source === "none"}
              onChange={(event) => onPreview({ ...draft, overlay: event.target.valueAsNumber })} />
          </label>
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <div className="workspace-actions">
          <button type="button" className="workspace-button" disabled={saving}
            onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="submit" className="workspace-button primary" disabled={saving}>{saving ? "Applying…" : "Apply"}</button>
        </div>
      </form>
    </dialog>
  );
}
