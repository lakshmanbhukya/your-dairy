"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getIdentity } from "@/lib/supabase/server";
import { isWallpaperSizeAllowed, wallpaperBucket, wallpaperExtension, wallpaperMime, wallpaperOptions } from "@/lib/wallpaper";

const extensions = z.enum(["jpg", "png", "webp"]);
const objectName = z.templateLiteral([z.uuid(), ".", extensions]);

export async function prepareWallpaperUpload(input: unknown) {
  const extension = extensions.safeParse(input);
  const identity = await getIdentity();
  if (!identity || !extension.success) return { error: "The upload could not be prepared." };
  const path = `${identity.userId}/${crypto.randomUUID()}.${extension.data}`;
  const { data, error } = await identity.supabase.storage.from(wallpaperBucket).createSignedUploadUrl(path);
  if (error) return { error: "The upload could not be prepared. Try again." };
  return { path, token: data.token };
}

export async function saveWallpaper(form: FormData): Promise<{ error?: string; warning?: string }> {
  const identity = await getIdentity();
  if (!identity) return { error: "Sign in again to change your wallpaper." };
  const options = wallpaperOptions.safeParse({
    overlay: Number(form.get("overlay") ?? NaN), position: form.get("position"), fit: form.get("fit"),
    source: form.get("source"), texture: form.get("texture"),
  });
  if (!options.success) return { error: "Check the wallpaper settings." };
  const operation = form.get("operation");
  if (operation !== "keep" && operation !== "replace" && operation !== "remove") {
    return { error: "Choose a wallpaper action." };
  }
  if (operation === "replace" && options.data.source !== "custom") {
    return { error: "Choose Custom to use the uploaded image." };
  }
  const { supabase, userId } = identity;
  const { data: existing, error: loadError } = await supabase.from("user_preferences")
    .select("background_path, updated_at").eq("user_id", userId).maybeSingle();
  if (loadError) return { error: "Wallpaper settings could not be loaded. Try again." };

  const bucket = supabase.storage.from(wallpaperBucket);
  const original = existing?.background_path ?? null;
  if (options.data.source === "custom" && (operation === "remove" || (!original && operation === "keep"))) {
    return { error: "Choose an image to use the custom wallpaper." };
  }
  let nextPath = operation === "remove" ? null : original;
  let uploaded: string | undefined;
  if (operation === "replace") {
    const path = form.get("uploadedPath");
    const prefix = `${userId}/`;
    if (typeof path !== "string" || !path.startsWith(prefix) ||
      !objectName.safeParse(path.slice(prefix.length)).success) {
      return { error: "The image upload could not be verified." };
    }
    if (path !== original) {
      const { data: file, error } = await bucket.download(path);
      if (error || !file) return { error: "The image upload could not be verified." };
      const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      const extension = wallpaperExtension(file.type, header);
      if (!isWallpaperSizeAllowed(file.size) || !extension ||
        !path.endsWith(`.${extension}`) || file.type !== wallpaperMime[extension]) {
        await bucket.remove([path]);
        return { error: "Choose a valid JPEG, PNG, or WebP image under 2 MB." };
      }
      uploaded = path;
    }
    nextPath = path;
  }

  const values = {
    background_path: nextPath, background_overlay: options.data.overlay,
    background_position: options.data.position, background_fit: options.data.fit,
    background_source: options.data.source, paper_texture: options.data.texture,
  };
  const result = existing
    ? await supabase.from("user_preferences").update(values)
      .eq("user_id", userId).eq("updated_at", existing.updated_at).select("user_id").maybeSingle()
    : await supabase.from("user_preferences").insert({ user_id: userId, ...values }).select("user_id").single();
  if (result.error || !result.data) {
    // A lost response can hide a successful write. Only remove an upload after a definite conflict.
    if (uploaded && (!result.error || result.error.code === "23505")) {
      const current = await supabase.from("user_preferences")
        .select("background_path").eq("user_id", userId).maybeSingle();
      if (!current.error && current.data?.background_path !== uploaded) await bucket.remove([uploaded]);
    }
    return { error: "The wallpaper change could not be confirmed. Reload Settings and try again." };
  }
  revalidatePath("/settings");
  revalidatePath("/entries");
  revalidatePath("/entries/[id]", "page");
  if (original && original !== nextPath && original.startsWith(`${userId}/`)) {
    const { error } = await bucket.remove([original]);
    if (error) return { warning: "Settings saved. The previous image could not be removed from private storage." };
  }
  return {};
}
