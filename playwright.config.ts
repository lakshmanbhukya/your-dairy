import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3177";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  workers: 1,
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL,
  },
  webServer: {
    command: "node e2e/start-server.mjs",
    url: `${baseURL}/login`,
    timeout: 120_000,
  },
});
