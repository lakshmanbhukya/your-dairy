if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
  try { process.loadEnvFile(".env.local"); } catch {}
}

import { defineConfig } from "@playwright/test";
import { clerkFrontend, localSupabase, origin, port } from "./e2e/clerk-test.mjs";

clerkFrontend();
localSupabase();

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  workers: 1,
  use: {
    baseURL: origin,
    channel: process.env.PLAYWRIGHT_CHANNEL,
  },
  webServer: {
    command: `node node_modules/next/dist/bin/next start --hostname localhost --port ${port}`,
    url: `${origin}/login`,
    timeout: 120_000,
  },
});
