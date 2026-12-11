import { getIdentity } from "@/lib/supabase/server";

export async function GET() {
  const identity = await getIdentity();
  if (!identity) return new Response("Sign in first.", { status: 401 });
  const { supabase, userId } = identity;
  const { data: preferences, error } = await supabase.from("user_preferences")
    .select("background_fit,background_position,background_overlay,background_source,paper_texture")
    .eq("user_id", userId).maybeSingle();
  if (error) return new Response("The diary could not be exported.", { status: 502 });
  const envelope = JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), preferences });
  const encoder = new TextEncoder();
  const size = 20;
  let cursor: string | undefined;
  function readBatch() {
    let query = supabase.from("entries").select("id,title,entry_date,content,content_text,created_at,updated_at,deleted_at")
      .eq("user_id", userId).order("id").limit(size);
    if (cursor) query = query.gt("id", cursor);
    return query;
  }
  const first = await readBatch();
  if (first.error) return new Response("The diary could not be exported.", { status: 502 });

  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const entries = JSON.stringify(first.data).slice(1, -1);
      controller.enqueue(encoder.encode(`${envelope.slice(0, -1)},"entries":[${entries}`));
      cursor = first.data.at(-1)?.id;
      if (first.data.length < size) {
        controller.enqueue(encoder.encode("]}"));
        controller.close();
      }
    },
    async pull(controller) {
      const { data, error } = await readBatch();
      if (error) {
        controller.error(new Error("The diary export was interrupted."));
        return;
      }
      if (data.length) controller.enqueue(encoder.encode(`,${JSON.stringify(data).slice(1, -1)}`));
      cursor = data.at(-1)?.id;
      if (data.length < size) {
        controller.enqueue(encoder.encode("]}"));
        controller.close();
      }
    },
  });
  return new Response(body, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="daytrace.json"',
    },
  });
}
