import assert from "node:assert/strict";

export const port = Number(process.env.DIARY_TEST_PORT ?? 3181);
assert(Number.isInteger(port) && port > 0 && port <= 65535, "DIARY_TEST_PORT must be a valid port.");
export const origin = `http://localhost:${port}`;

export function localSupabase() {
  const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key } = process.env;
  assert(url && key && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname),
    "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY for an isolated local stack.");
  return { url, key };
}

export function clerkFrontend() {
  const { NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: key, CLERK_SECRET_KEY: secret } = process.env;
  assert(key?.startsWith("pk_test_") && secret?.startsWith("sk_test_"), "Use Clerk development keys.");
  return Buffer.from(key.slice("pk_test_".length), "base64").toString().replace(/\$$/, "");
}

export async function clerk(path, method = "GET") {
  clerkFrontend();
  const response = await fetch(`https://api.clerk.com/v1/${path}`, {
    method,
    headers: { Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}` },
    signal: AbortSignal.timeout(15_000),
  });
  assert(response.ok, `Clerk API returned ${response.status}.`);
  return response.status === 204 ? null : response.json();
}

/** @param {import('@playwright/test').BrowserContext} context @param {string} token */
export async function installTestingToken(context, token) {
  await context.route(`https://${clerkFrontend()}/v1/**`, async (route) => {
    const url = new URL(route.request().url());
    url.searchParams.set("__clerk_testing_token", token);
    try {
      if (route.request().isNavigationRequest()) {
        await route.continue({ url: url.href });
        return;
      }
      const response = await route.fetch({ url: url.href, maxRedirects: 0 });
      const json = await response.json().catch(() => null);
      // Match Clerk's Playwright helper for the development test client.
      if (json?.response?.captcha_bypass === false) json.response.captcha_bypass = true;
      if (json?.client?.captcha_bypass === false) json.client.captcha_bypass = true;
      await route.fulfill(json ? { response, json } : { response });
    } catch {
      // Playwright network errors can include the testing token in the URL.
      await route.abort().catch(() => {});
    }
  });
}
