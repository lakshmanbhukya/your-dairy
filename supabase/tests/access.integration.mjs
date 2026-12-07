import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";

const { SUPABASE_TEST_URL: url, SUPABASE_TEST_PUBLISHABLE_KEY: key } = process.env;
const bucket = "diary-backgrounds";
const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aNsAAAAASUVORK5CYII=",
  "base64",
);

function freshClient() {
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

async function signIn(prefix) {
  const email = process.env[`${prefix}_EMAIL`];
  const password = process.env[`${prefix}_PASSWORD`];
  assert.ok(email && password, `Create a local test account and set ${prefix}_EMAIL and ${prefix}_PASSWORD`);

  const client = freshClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  assert.ifError(error);
  return { client, id: data.user.id };
}

test("local diary data and wallpaper stay within their authenticated owner", {
  skip: !url || !key ? "Set local Supabase test connection details" : false,
}, async (t) => {
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname), "Use a local test project");
  const owner = await signIn("SUPABASE_TEST_OWNER");
  const stranger = await signIn("SUPABASE_TEST_OTHER");
  const anon = freshClient();
  assert.notEqual(stranger.id, owner.id);

  const entryId = randomUUID();
  const path = `${owner.id}/${randomUUID()}.png`;
  const image = owner.client.storage.from(bucket);
  const { data: previous, error: preferencesError } = await owner.client
    .from("user_preferences").select().eq("user_id", owner.id).maybeSingle();
  assert.ifError(preferencesError);

  t.after(async () => {
    const restore = previous
      ? owner.client.from("user_preferences").upsert(previous)
      : owner.client.from("user_preferences").delete().eq("user_id", owner.id);
    const results = await Promise.all([
      restore,
      owner.client.from("entries").delete().eq("id", entryId),
      image.remove([path]),
    ]);
    for (const result of results) assert.ifError(result.error);
  });

  const { data: entry, error: insertError } = await owner.client.from("entries")
    .insert({ id: entryId, title: "Fictional test entry", entry_date: "2026-01-01" }).select().single();
  assert.ifError(insertError);
  assert.equal(entry.user_id, owner.id);
  assert.equal(entry.revision, 0);

  const { data: saved, error: saveError } = await owner.client.from("entries")
    .update({ revision: 1 }).eq("id", entryId).eq("revision", 0).select().single();
  assert.ifError(saveError);
  assert.equal(saved.revision, 1);
  assert.notEqual(saved.updated_at, entry.updated_at);
  const staleSave = await owner.client.from("entries")
    .update({ revision: 1 }).eq("id", entryId).eq("revision", 0).select();
  assert.ifError(staleSave.error);
  assert.deepEqual(staleSave.data, []);

  const { error: uploadError } = await image.upload(path, pixel, { contentType: "image/png" });
  assert.ifError(uploadError);
  const { error: preferenceWriteError } = await owner.client.from("user_preferences")
    .upsert({ user_id: owner.id, background_path: path });
  assert.ifError(preferenceWriteError);

  const { data: signed, error: signError } = await image.createSignedUrl(path, 60);
  assert.ifError(signError);
  const response = await fetch(signed.signedUrl);
  assert.equal(response.ok, true);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), pixel);

  const { error: publicError } = await anon.from("entries").select("id").eq("id", entryId);
  assert.ok(publicError);
  const { error: anonymousImageError } = await anon.storage.from(bucket).createSignedUrl(path, 60);
  assert.ok(anonymousImageError);
  const foreignOperations = [
    stranger.client.from("entries").select("id").eq("id", entryId),
    stranger.client.from("user_preferences").select("user_id").eq("user_id", owner.id),
    stranger.client.from("entries").update({ title: "Fictional test edit" }).eq("id", entryId).select("id"),
    stranger.client.from("entries").delete().eq("id", entryId).select("id"),
  ];
  for (const operation of foreignOperations) {
    const { data, error } = await operation;
    assert.ifError(error);
    assert.deepEqual(data, []);
  }

  const { error: foreignInsert } = await stranger.client.from("entries")
    .insert({ user_id: owner.id, entry_date: "2026-01-01" });
  assert.equal(foreignInsert?.code, "42501");
  const { error: foreignImage } = await stranger.client.storage.from(bucket).createSignedUrl(path, 60);
  assert.ok(foreignImage);
  const { error: foreignDownload } = await stranger.client.storage.from(bucket).download(path);
  assert.ok(foreignDownload);
  await stranger.client.storage.from(bucket).remove([path]);
  const stillOwned = await image.download(path);
  assert.ifError(stillOwned.error);
});
