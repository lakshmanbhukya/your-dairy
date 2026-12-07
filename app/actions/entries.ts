"use server";

import { z } from "zod";
import { getIdentity } from "@/lib/supabase/server";
import { diaryDate, emptyDocument, entryId, parseDocument } from "@/lib/entry-validation";

const mutation = z.object({
  id: entryId,
  title: z.string().max(200),
  date: diaryDate,
  revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1),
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
    .select("id").eq("id", id).eq("user_id", userId).maybeSingle();
  return existing.data ? { id: existing.data.id } : { error: "The entry could not be created. Try again." };
}

export async function saveEntry(input: unknown) {
  const identity = await getIdentity();
  if (!identity) return { error: "Sign in again before retrying." };
  const parsed = mutation.safeParse(input);
  if (!parsed.success) return { error: "Check the title and diary date before retrying." };
  const { id, title, date, revision, content } = parsed.data;
  let document;
  try {
    document = parseDocument(content);
  } catch {
    return { error: "Check the entry size and any links before retrying." };
  }
  const { supabase, userId } = identity;
  const { data, error } = await supabase.from("entries")
    .update({
      title, entry_date: date, content: document.content, content_text: document.text,
      revision: revision + 1,
    })
    .eq("id", id).eq("user_id", userId).eq("revision", revision)
    .select("revision").maybeSingle();
  if (error) return { error: "The entry could not be saved. Try again." };
  if (!data) return { conflict: true as const };
  return { revision: data.revision };
}

export async function deleteEntry(id: string, revision: number) {
  const identity = await getIdentity();
  if (!identity || !entryId.safeParse(id).success || !Number.isSafeInteger(revision)) {
    return { error: "The entry could not be deleted." };
  }
  const { supabase, userId } = identity;
  const { data, error } = await supabase.from("entries").delete()
    .eq("id", id).eq("user_id", userId).eq("revision", revision).select("id").maybeSingle();
  if (error || !data) return { error: "The entry could not be deleted. Reload and try again." };
  return { success: true as const };
}
