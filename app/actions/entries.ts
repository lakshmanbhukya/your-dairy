"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getIdentity } from "@/lib/supabase/server";
import { diaryDate, emptyDocument, entryId, parseDocument } from "@/lib/entry-validation";

const entryRevision = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1);
const mutation = z.object({
  id: entryId,
  title: z.string().max(200),
  revision: entryRevision,
  content: z.unknown(),
});

export async function createEntry(id: string, date: string) {
  const identity = await getIdentity();
  if (!identity) return { error: "Sign in again to create an entry." };
  if (!entryId.safeParse(id).success || !diaryDate.safeParse(date).success) {
    return { error: "Choose a valid diary date." };
  }
  const { supabase, userId } = identity;
  const { data, error } = await supabase.from("entries")
    .upsert({ id, user_id: userId, entry_date: date, content: emptyDocument }, {
      onConflict: "id", ignoreDuplicates: true,
    })
    .select("id").maybeSingle();
  if (error) return { error: "The entry could not be created. Try again." };
  if (data) return { id: data.id };
  const existing = await supabase.from("entries")
    .select("id").eq("id", id).eq("user_id", userId).is("deleted_at", null).maybeSingle();
  return existing.data ? { id: existing.data.id } : { error: "The entry could not be created. Try again." };
}

export async function saveEntry(input: unknown) {
  const identity = await getIdentity();
  if (!identity) return { error: "Sign in again before retrying." };
  const parsed = mutation.safeParse(input);
  if (!parsed.success) return { error: "Check the entry title before retrying." };
  const { id, title, revision, content } = parsed.data;
  let document;
  try {
    document = parseDocument(content);
  } catch {
    return { error: "Check the entry size and any links before retrying." };
  }
  const { supabase, userId } = identity;
  const { data, error } = await supabase.from("entries")
    .update({
      title, content: document.content, content_text: document.text,
      revision: revision + 1,
    })
    .eq("id", id).eq("user_id", userId).eq("revision", revision)
    .is("deleted_at", null)
    .select("revision").maybeSingle();
  if (error) return { error: "The entry could not be saved. Try again." };
  if (!data) return { conflict: true as const };
  // Return the current workspace in the mutation response and invalidate
  // previously visited diary routes, including the resume entry on home.
  revalidatePath("/(diary)", "layout");
  return { revision: data.revision };
}

export async function moveEntryToTrash(id: string, revision: number) {
  return changeTrashState(id, revision, true);
}

export async function restoreEntry(id: string, revision: number) {
  return changeTrashState(id, revision, false);
}

async function changeTrashState(id: string, revision: number, trash: boolean) {
  const identity = await getIdentity();
  if (!identity || !entryId.safeParse(id).success || !entryRevision.safeParse(revision).success) {
    return { error: "The entry could not be changed." };
  }
  const { supabase, userId } = identity;
  const update = supabase.from("entries")
    .update({ deleted_at: trash ? new Date().toISOString() : null, revision: revision + 1 })
    .eq("id", id).eq("user_id", userId).eq("revision", revision);
  const { data, error } = await (trash ? update.is("deleted_at", null) : update.not("deleted_at", "is", null))
    .select("id,revision").maybeSingle();
  if (error || !data) return { error: "The change could not be confirmed. Reload and try again." };
  return { entry: data };
}

export async function permanentlyDeleteEntry(id: string, revision: number) {
  const identity = await getIdentity();
  if (!identity || !entryId.safeParse(id).success || !entryRevision.safeParse(revision).success) {
    return { error: "The entry could not be deleted." };
  }
  const { supabase, userId } = identity;
  const { data, error } = await supabase.from("entries").delete()
    .eq("id", id).eq("user_id", userId).eq("revision", revision)
    .not("deleted_at", "is", null).select("id").maybeSingle();
  if (error || !data) return { error: "The entry could not be deleted. Reload and try again." };
  return { success: true as const };
}
