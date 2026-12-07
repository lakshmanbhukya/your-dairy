import { getIdentity } from "@/lib/supabase/server";
import { wallpaperBucket } from "@/lib/wallpaper";

export async function GET() {
  const identity = await getIdentity();
  if (!identity) return new Response("Sign in first.", { status: 401 });
  const { supabase, userId } = identity;
  const { data: preference, error: preferenceError } = await supabase.from("user_preferences")
    .select("background_path").eq("user_id", userId).maybeSingle();
  if (preferenceError) return new Response("Wallpaper could not be downloaded.", { status: 502 });
  const path = preference?.background_path;
  if (!path?.startsWith(`${userId}/`)) return new Response("Wallpaper not found.", { status: 404 });
  const extension = path.split(".").at(-1);
  const filename = ["jpg", "png", "webp"].includes(extension ?? "") ? `wallpaper.${extension}` : "wallpaper";
  const { data, error } = await supabase.storage.from(wallpaperBucket).createSignedUrl(path, 60, { download: filename });
  if (error) return new Response("Wallpaper could not be downloaded.", { status: 502 });
  return new Response(null, {
    status: 302,
    headers: { "Cache-Control": "private, no-store", Location: data.signedUrl },
  });
}
