import { auth } from "@clerk/nextjs/server";
import { createClient } from "@supabase/supabase-js";
import { connection } from "next/server";
import { cache } from "react";
import type { Database } from "@/lib/database.types";
import { getSupabaseConfig } from "./config";

export const getIdentity = cache(async () => {
  await connection();
  const { userId, sessionId, getToken } = await auth();
  if (!userId || !sessionId || !(await getToken())) return null;
  const config = getSupabaseConfig();
  if (!config) throw new Error("Supabase environment variables are missing.");

  const supabase = createClient<Database>(config.url, config.key, {
    accessToken: getToken,
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
  return { supabase, userId };
});
