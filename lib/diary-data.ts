import { notFound, redirect } from "next/navigation";
import type { JSONContent } from "@tiptap/core";
import { getIdentity } from "@/lib/supabase/server";
import { entryId, literalSearch } from "@/lib/entry-fields";
import { wallpaperBucket, wallpaperOptions, type Wallpaper } from "@/lib/wallpaper";

type Supabase = NonNullable<Awaited<ReturnType<typeof getIdentity>>>["supabase"];
export type DiarySearch = { q?: string | string[]; page?: string | string[] };

export async function readWallpaper(supabase: Supabase, userId: string): Promise<Wallpaper> {
  const { data, error } = await supabase.from("user_preferences")
    .select("background_path, background_overlay, background_position, background_fit, background_source, paper_texture")
    .eq("user_id", userId).maybeSingle();
  if (error) throw new Error("Wallpaper settings could not be loaded.");

  const path = data?.background_path;
  const source = wallpaperOptions.shape.source.safeParse(data?.background_source);
  const signed = path?.startsWith(`${userId}/`)
    ? await supabase.storage.from(wallpaperBucket).createSignedUrl(path, 3600)
    : null;
  return {
    url: signed?.data?.signedUrl ?? null,
    hasImage: Boolean(path),
    overlay: data?.background_overlay ?? 80,
    position: data?.background_position ?? "center",
    fit: data?.background_fit ?? "cover",
    source: source.success && (source.data !== "custom" || path) ? source.data : path ? "custom" : "none",
    texture: data?.paper_texture ?? "ruled",
  };
}

export async function loadDiary(search: DiarySearch, { id, home = false, includeWallpaper = true }: {
  id?: string; home?: boolean; includeWallpaper?: boolean;
} = {}) {
  const identity = await getIdentity();
  if (!identity) redirect("/login");
  if (id && !entryId.safeParse(id).success) notFound();
  const { supabase, userId } = identity;
  const query = typeof search.q === "string"
    ? search.q.replaceAll("\0", "").replace(/[\t\r\n]/g, " ").trim().slice(0, 200)
    : "";
  const offset = typeof search.page === "string" && /^\d{1,6}$/.test(search.page)
    ? Math.max(0, Number(search.page) - 1) : 0;
  const pageSize = 30;
  let listing = supabase.from("entries")
    .select("id,title,entry_date")
    .eq("user_id", userId)
    .is("deleted_at", null)
    .order("entry_date", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset * pageSize, (offset + 1) * pageSize);
  if (query) {
    const term = literalSearch(query);
    listing = listing.or(`title.imatch.${term},content_text.imatch.${term}`);
  }
  const entryRequest = id ? supabase.from("entries").select("id,title,entry_date,content,revision")
    .eq("user_id", userId).eq("id", id).is("deleted_at", null).maybeSingle() : null;
  const resumeRequest = home && !query && offset === 0
    ? supabase.from("entries").select("id,title")
      .eq("user_id", userId).is("deleted_at", null)
      .order("updated_at", { ascending: false }).order("id", { ascending: false })
      .limit(1).maybeSingle()
    : null;
  const [list, entry, wallpaper, resume] = await Promise.all([
    listing, entryRequest, includeWallpaper ? readWallpaper(supabase, userId) : undefined, resumeRequest,
  ]);
  if (list.error || entry?.error || resume?.error) throw new Error("Diary entries could not be loaded.");
  if (id && !entry?.data) notFound();
  const entries = list.data ?? [];
  const href = (page: number) => {
    const params = new URLSearchParams({ page: String(page) });
    if (query) params.set("q", query);
    return `/entries?${params}`;
  };
  return {
    entries: entries.slice(0, pageSize),
    entry: entry?.data ? { ...entry.data, content: entry.data.content as JSONContent } : undefined,
    resumeEntry: resume?.data ?? undefined,
    query,
    page: offset + 1,
    wallpaper: wallpaper ?? { url: null, hasImage: false, overlay: 80, position: "center", fit: "cover", source: "none", texture: "ruled" } satisfies Wallpaper,
    nextPage: entries.length > pageSize ? href(offset + 2) : undefined,
    previousPage: offset > 0 ? href(offset) : undefined,
  };
}

export async function loadTrash(page: string | string[] | undefined) {
  const identity = await getIdentity();
  if (!identity) redirect("/login");
  const { supabase, userId } = identity;
  const offset = typeof page === "string" && /^\d{1,6}$/.test(page)
    ? Math.max(0, Number(page) - 1) : 0;
  const pageSize = 30;
  const { data, error } = await supabase.from("entries").select("id,title,entry_date,revision,deleted_at")
    .eq("user_id", userId).not("deleted_at", "is", null)
    .order("deleted_at", { ascending: false }).order("id", { ascending: false })
    .range(offset * pageSize, (offset + 1) * pageSize);
  if (error) throw new Error("Trash could not be loaded.");
  return {
    entries: data.slice(0, pageSize),
    previous: offset > 0 ? `/trash?page=${offset}` : undefined,
    next: data.length > pageSize ? `/trash?page=${offset + 2}` : undefined,
  };
}
