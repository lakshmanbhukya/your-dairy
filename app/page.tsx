import { redirect } from "next/navigation";
import { getIdentity } from "@/lib/supabase/server";

export default async function Home() {
  redirect((await getIdentity()) ? "/entries" : "/login");
}
