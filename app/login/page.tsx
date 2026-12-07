import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Leaf } from "lucide-react";
import { hasSupabaseConfig } from "@/lib/supabase/config";
import { getIdentity } from "@/lib/supabase/server";
import { LoginForm } from "./login-form";
import styles from "./login.module.css";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getIdentity()) redirect("/entries");

  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="login-heading">
        <div className={styles.brand}>
          <span><Leaf size={19} aria-hidden="true" /></span>
          My Diary
        </div>
        <h1 id="login-heading">Sign in to your diary</h1>
        {hasSupabaseConfig() ? (
          <LoginForm />
        ) : (
          <p className={styles.setup}>
            Connect your Supabase project by setting its URL and publishable key in <code>.env.local</code>.
          </p>
        )}
      </section>
    </main>
  );
}
