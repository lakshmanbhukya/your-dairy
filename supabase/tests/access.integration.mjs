import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";

const { SUPABASE_TEST_URL: url, SUPABASE_TEST_PUBLISHABLE_KEY: key } = process.env;
const bucket = "diary-backgrounds";
const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aNsAAAAASUVORK5CYII=",
  "base64",
);

function freshClient(endpoint, publishableKey) {
  return createClient(endpoint, publishableKey, { auth: { autoRefreshToken: false, persistSession: false } });
}

export async function legacySession(endpoint, publishableKey, email, password) {
  const client = freshClient(endpoint, publishableKey);
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  assert.ifError(error);
  return { client, id: data.user.id };
}

export async function verifyDiaryAccess(endpoint, publishableKey, owner, stranger) {
  assert.ok(endpoint && new URL(endpoint), "Set a valid Supabase URL");
  const anon = freshClient(endpoint, publishableKey);
  assert.notEqual(stranger.id, owner.id);

  const entryId = randomUUID();
  const path = `${owner.id}/${randomUUID()}.png`;
  const boundaryPath = `${owner.id}/${randomUUID()}.png`;
  const image = owner.client.storage.from(bucket);
  const { data: previous, error: preferencesError } = await owner.client
    .from("user_preferences").select().eq("user_id", owner.id).maybeSingle();
  assert.ifError(preferencesError);

  try {
    const { data: entry, error: insertError } = await owner.client.from("entries")
      .insert({ id: entryId, user_id: owner.id, title: "Fictional test entry", entry_date: "2026-01-01" }).select().single();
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

    const { data: uploadTarget, error: uploadTargetError } = await image.createSignedUploadUrl(boundaryPath);
    assert.ifError(uploadTargetError);
    const boundaryImage = Buffer.alloc(2_000_000);
    pixel.copy(boundaryImage);
    const uploadViaToken = anon.storage.from(bucket);
    const { error: tooLarge } = await uploadViaToken.uploadToSignedUrl(
      boundaryPath, uploadTarget.token, new Blob([boundaryImage], { type: "image/png" }),
    );
    assert.ok(tooLarge, "Storage must reject a 2 MB signed upload");
    const { error: belowLimit } = await uploadViaToken.uploadToSignedUrl(
      boundaryPath, uploadTarget.token, new Blob([boundaryImage.subarray(0, -1)], { type: "image/png" }),
    );
    assert.ifError(belowLimit);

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

    const deletedAt = new Date().toISOString();
    const trashed = await owner.client.from("entries")
      .update({ deleted_at: deletedAt, revision: 2 }).eq("id", entryId).eq("revision", 1).select().single();
    assert.ifError(trashed.error);
    assert.equal(trashed.data.revision, 2);
    const privateTrashOperations = [
      stranger.client.from("entries").select("id").eq("id", entryId).not("deleted_at", "is", null),
      stranger.client.from("entries").update({ deleted_at: null, revision: 3 })
        .eq("id", entryId).eq("revision", 2).not("deleted_at", "is", null).select("id"),
    ];
    for (const operation of privateTrashOperations) {
      const { data, error } = await operation;
      assert.ifError(error);
      assert.deepEqual(data, []);
    }
    const signedOutTrash = await anon.from("entries").select("id").not("deleted_at", "is", null);
    assert.ok(signedOutTrash.error);
    const restored = await owner.client.from("entries").update({ deleted_at: null, revision: 3 })
      .eq("id", entryId).eq("revision", 2).not("deleted_at", "is", null).select().single();
    assert.ifError(restored.error);
    assert.equal(restored.data.deleted_at, null);
    assert.equal(restored.data.title, entry.title);
    assert.equal(restored.data.entry_date, entry.entry_date);

    const { error: foreignInsert } = await stranger.client.from("entries")
      .insert({ user_id: owner.id, entry_date: "2026-01-01" });
    assert.equal(foreignInsert?.code, "42501");
    const { error: reassign } = await owner.client.from("entries").update({ user_id: stranger.id }).eq("id", entryId);
    assert.equal(reassign?.code, "42501");
    const { error: foreignImage } = await stranger.client.storage.from(bucket).createSignedUrl(path, 60);
    assert.ok(foreignImage);
    const { error: foreignDownload } = await stranger.client.storage.from(bucket).download(path);
    assert.ok(foreignDownload);
    const { error: foreignUpload } = await stranger.client.storage.from(bucket)
      .createSignedUploadUrl(`${owner.id}/${randomUUID()}.png`);
    assert.ok(foreignUpload);
    await stranger.client.storage.from(bucket).remove([path]);
    const stillOwned = await image.download(path);
    assert.ifError(stillOwned.error);
  } finally {
    const restore = previous
      ? owner.client.from("user_preferences").upsert(previous)
      : owner.client.from("user_preferences").delete().eq("user_id", owner.id);
    const results = await Promise.all([
      restore,
      owner.client.from("entries").delete().eq("id", entryId),
      image.remove([path, boundaryPath]),
    ]);
    for (const result of results) assert.ifError(result.error);
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  test("local diary data and wallpaper stay within their authenticated owner", {
    skip: !url || !key ? "Set local Supabase test connection details" : false,
  }, async () => {
    const session = (name) => {
      const token = process.env[`SUPABASE_TEST_${name}_TOKEN`];
      const id = process.env[`SUPABASE_TEST_${name}_ID`];
      assert(token && id, "Supply session tokens and user IDs from two Clerk development sessions.");
      return { id, client: createClient(url, key, { accessToken: async () => token }) };
    };
    await verifyDiaryAccess(url, key, session("OWNER"), session("OTHER"));
  });
}
