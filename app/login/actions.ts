"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { hasSupabaseConfig } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

const credentials = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(1024),
});

export async function signIn(_previous: string, formData: FormData): Promise<string> {
  if (!hasSupabaseConfig()) return "Set up Supabase before signing in.";

  const parsed = credentials.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return "Enter your email address and password.";

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return "Could not sign in. Check your email and password and try again.";

  revalidatePath("/", "layout");
  redirect("/entries");
}

export async function signOut(): Promise<void> {
  if (hasSupabaseConfig()) {
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) throw new Error("Could not sign out. Try again.");
    revalidatePath("/", "layout");
  }

  redirect("/login");
}
