import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, expect as playwrightExpect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { legacySession, verifyDiaryAccess } from "../supabase/tests/access.integration.mjs";

import { clerk, clerkFrontend, installTestingToken, localSupabase, origin } from "./clerk-test.mjs";

const frontend = clerkFrontend();
const expect = playwrightExpect.configure({ timeout: 25_000 });
const report = process.env.CLERK_SMOKE_OUTPUT ?? "test-results/clerk-smoke";
const dataCheck = process.env.CLERK_SMOKE_DATA === "1";
const { NEXT_PUBLIC_SUPABASE_URL: supabaseUrl, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: supabaseKey,
  CLERK_SMOKE_LEGACY_EMAIL: legacyEmail, CLERK_SMOKE_LEGACY_PASSWORD: legacyPassword,
  CLERK_SMOKE_LEGACY_ENTRY_ID: legacyEntryId, CLERK_SMOKE_LEGACY_WALLPAPER_PATH: legacyWallpaperPath } = process.env;
const newAddress = () => `diary-${randomUUID().slice(0, 8)}+clerk_test@example.com`;
const email = dataCheck && legacyEmail ? legacyEmail : newAddress();
const otherEmail = newAddress();
if (dataCheck) {
  localSupabase();
  if ([legacyEmail, legacyPassword, legacyEntryId, legacyWallpaperPath].some(Boolean)) {
    assert(legacyEmail?.endsWith("+clerk_test@example.com") && legacyPassword && legacyEntryId && legacyWallpaperPath,
      "Supply the fictional legacy account and its seeded entry and wallpaper.");
  }
}
const password = Array.from(randomBytes(8), (byte) => String.fromCharCode(97 + byte % 26)).join("");
const replacement = randomBytes(20).toString("hex");

await mkdir(report, { recursive: true });
for (const address of dataCheck ? [email, otherEmail] : [email]) {
  const existing = await clerk(`users?email_address=${encodeURIComponent(address)}`);
  assert.equal(existing.length, 0, "Use fresh fictional Clerk accounts.");
}
const { token } = await clerk("testing_tokens", "POST");
const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL || "msedge",
  ignoreDefaultArgs: ["--disable-back-forward-cache"],
});
const viewports = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
const emptyHeading = "A quiet place to write";
async function browserContext() {
  const sessionContext = await browser.newContext({ baseURL: origin, viewport: viewports.desktop });
  await installTestingToken(sessionContext, token);
  return sessionContext;
}
const context = await browserContext();
const page = await context.newPage();
page.setDefaultTimeout(25_000);
const clerkErrors = [];
const authRequests = [];
page.on("response", async (response) => {
  const { hostname, pathname } = new URL(response.url());
  if (hostname !== frontend) return;
  if (response.request().method() === "POST") {
    authRequests.push(`${pathname.replace(/\/(sia|sua|sess)_[^/]+/g, "/$1")}: ${response.status()}`);
  }
  if (response.status() < 400) return;
  const body = await response.json().catch(() => null);
  clerkErrors.push(...(body?.errors ?? []).map(({ code }) => code));
});
const checks = [];

async function check(name, run) {
  clerkErrors.length = 0;
  authRequests.length = 0;
  try {
    await run();
    console.log(`PASS ${name}`);
  } catch (error) {
    checks.push(name);
    // Browser error strings may include short-lived Clerk tokens.
    const detail = error.cause?.code ?? error.code ?? error.status
      ?? error.message.split("\n").filter((line) => /^(Locator|Expected):/.test(line));
    const location = error.stack?.split("\n").find((line) => /(?:clerk-smoke|access\.integration)\.mjs:\d+/.test(line))
      ?.match(/(?:clerk-smoke|access\.integration)\.mjs:\d+/)?.[0];
    console.error(`FAIL ${name} (${error.name}) at ${new URL(page.url()).pathname}`, { location, detail, clerkErrors, authRequests });
  }
}

async function screenshot(name) {
  await page.screenshot({ path: join(report, `${name}.png`), fullPage: true });
}

function signupField(name, target = page) {
  return target.locator(`input[name="${name}"]`);
}

async function submitSignup(address, candidate, target = page) {
  await target.goto("/sign-up");
  await signupField("emailAddress", target).fill(address);
  await signupField("password", target).fill(candidate);
  await target.getByRole("button", { name: "Continue", exact: true }).click();
}

async function enterCode(code = "424242", target = page) {
  const field = target.getByRole("textbox", { name: /verification code/i });
  await field.fill("");
  await field.pressSequentially(code);
}

async function signOut() {
  const entries = page.getByRole("button", { name: "Entries", exact: true });
  if (await entries.isVisible()) await entries.click();
  await page.getByLabel("Profile menu", { exact: true }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
}

async function verifySignedInData() {
  async function session(target) {
    await target.waitForFunction(() => window.Clerk?.session?.id);
    const accessToken = () => target.evaluate(() => window.Clerk.session.getToken());
    const token = await accessToken();
    const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url"));
    assert.equal(claims.role, "authenticated", "Enable Clerk's native Supabase integration.");
    return { id: claims.sub, client: createClient(supabaseUrl, supabaseKey, { accessToken }) };
  }

  const otherContext = await browserContext();
  const other = await otherContext.newPage();
  const owner = await session(page);
  const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4////fwAJ+wP9KobjigAAAABJRU5ErkJggg==", "base64");
  const title = "Fictional Clerk diary entry";
  const exportSamples = Array.from({ length: 20 }, (_, index) => {
    const text = `Fictional formatted entry ${index + 1}`;
    return {
      id: randomUUID(), title: text, entry_date: `2026-01-${String(index + 1).padStart(2, "0")}`,
      content: { type: "doc", content: [{ type: "paragraph", content: [
        { type: "text", marks: [{ type: "bold" }], text },
      ] }] },
    };
  });
  let entryId;
  let wallpaperPath;
  try {
    await submitSignup(otherEmail, replacement, other);
    await enterCode("424242", other);
    await expect(other.getByRole("heading", { name: emptyHeading })).toBeVisible();
    const stranger = await session(other);
    await verifyDiaryAccess(supabaseUrl, supabaseKey, owner, stranger);

    await page.getByRole("button", { name: "New entry", exact: true }).click();
    await expect(page).toHaveURL(/\/entries\/[\da-f-]+$/);
    const entryPath = new URL(page.url()).pathname;
    entryId = entryPath.split("/").at(-1);
    await page.getByRole("textbox", { name: "Entry title" }).fill(title);
    await page.getByLabel("Diary content").fill("I saved this fictional entry.");
    const saveStatus = page.getByRole("article", { name: "Writing workspace" }).getByRole("status");
    await expect(saveStatus).toHaveText("All changes saved");
    await page.reload();
    await expect(page.getByRole("textbox", { name: "Entry title" })).toHaveValue(title);
    await expect(page.getByLabel("Diary content")).toHaveText("I saved this fictional entry.");
    await expect(saveStatus).toHaveText("All changes saved");
    await screenshot("saved-entry-desktop");

    await page.getByLabel("Profile menu", { exact: true }).filter({ visible: true }).click();
    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await page.getByLabel("Wallpaper image").setInputFiles({ name: "test.png", mimeType: "image/png", buffer: pixel });
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Wallpaper settings saved." })).toBeVisible();
    const { data: preference, error } = await owner.client.from("user_preferences").select("background_path").single();
    assert.ifError(error);
    wallpaperPath = preference.background_path;
    const wallpaper = await context.request.get("/api/wallpaper");
    assert.equal(wallpaper.status(), 200);
    assert.deepEqual(await wallpaper.body(), pixel);

    await other.goto(entryPath);
    await expect(other.getByText("This page could not be found.")).toBeVisible();
    await expect(other.getByRole("textbox", { name: "Entry title" })).toHaveCount(0);
    assert.equal((await otherContext.request.get("/api/wallpaper")).status(), 404);
    const otherExport = await otherContext.request.get("/api/export");
    assert.equal(otherExport.status(), 200);
    assert.deepEqual((await otherExport.json()).entries, []);
    assert.ifError((await owner.client.from("entries").insert(exportSamples.map((entry) => ({
      ...entry, user_id: owner.id, content_text: entry.title,
    })))).error);
    const ownExport = await context.request.get("/api/export");
    assert.equal(ownExport.status(), 200);
    assert.match(ownExport.headers()["cache-control"], /private, no-store/);
    const { entries, preferences, version } = await ownExport.json();
    assert.equal(version, 1);
    assert.equal(entries.length, exportSamples.length + 1);
    assert.equal(entries.find((entry) => entry.id === entryId)?.title, title);
    for (const expected of exportSamples) {
      const actual = entries.find((entry) => entry.id === expected.id);
      assert(actual);
      assert.deepEqual({ id: actual.id, title: actual.title, entry_date: actual.entry_date, content: actual.content }, expected);
    }
    assert(!("background_path" in preferences));

    if (legacyEmail) {
      const legacy = await legacySession(supabaseUrl, supabaseKey, legacyEmail, legacyPassword);
      assert.notEqual(legacy.id, owner.id);
      for (const [client, id, path] of [
        [legacy.client, entryId, wallpaperPath],
        [legacy.client, legacyEntryId, legacyWallpaperPath],
        [owner.client, legacyEntryId, legacyWallpaperPath],
      ]) {
        const { data, error } = await client.from("entries").select("id").eq("id", id);
        assert.ifError(error);
        assert.deepEqual(data, []);
        assert((await client.storage.from("diary-backgrounds").createSignedUrl(path, 60)).error);
      }
      const legacyExport = await fetch(new URL("/api/export", origin), {
        headers: { Authorization: `Bearer ${(await legacy.client.auth.getSession()).data.session.access_token}` },
      });
      assert.equal(legacyExport.status, 401);
      console.log("PASS same-email legacy isolation");
    }
    console.log("PASS Supabase access integration, private wallpaper download, and 21-entry export");
  } finally {
    const ids = [...exportSamples.map(({ id }) => id), ...(entryId ? [entryId] : [])];
    assert.ifError((await owner.client.from("entries").delete().in("id", ids)).error);
    const settings = await owner.client.from("user_preferences").select("background_path").maybeSingle();
    if (settings.data) {
      assert.ifError((await owner.client.from("user_preferences").delete().eq("user_id", owner.id)).error);
      if (settings.data.background_path) {
        assert.ifError((await owner.client.storage.from("diary-backgrounds").remove([settings.data.background_path])).error);
      }
    }
    await otherContext.close();
  }
}

async function verifyEmptyDiary() {
  await expect(page.getByRole("heading", { name: emptyHeading })).toBeVisible();
  const exported = await context.request.get("/api/export");
  assert.equal(exported.status(), 200);
  assert.deepEqual((await exported.json()).entries, []);
}

async function signInWithPassword(target, candidate) {
  await target.goto("/login");
  await target.locator('input[name="identifier"]').fill(email);
  await target.locator('input[name="password"]').fill(candidate);
  const prepared = target.waitForResponse((response) => new URL(response.url()).pathname.endsWith("/prepare_second_factor")
    && response.ok(), { timeout: 15_000 }).then(() => true, () => false);
  await target.getByRole("button", { name: "Continue", exact: true }).click();
  const diary = target.getByRole("heading", { name: emptyHeading });
  const code = target.getByRole("textbox", { name: /verification code/i });
  await expect(diary.or(code).first()).toBeVisible();
  if (await code.isVisible()) {
    assert(await prepared, "Clerk did not prepare the sign-in code.");
    await enterCode("424242", target);
  }
  await expect(diary).toBeVisible();
}

async function verifyAuthExperience() {
  for (const [size, viewport] of Object.entries(viewports)) {
    await page.setViewportSize(viewport);
    for (const [name, path] of [["login", "/login"], ["signup", "/sign-up"]]) {
      await check(`${name} at ${size} ${viewport.width}×${viewport.height}`, async () => {
        await page.goto(path);
        await expect(page.getByRole("button", { name: /google/i })).toBeVisible();
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await screenshot(`${name}-${size}`);
      });
    }
  }

  await page.setViewportSize(viewports.desktop);
  await check("rejects a seven-character password", async () => {
    await submitSignup(email, "z9K!q7P");
    await expect(page.getByText(/password.*(long|character)/i).first()).toBeVisible();
    assert.equal(new URL(page.url()).pathname, "/sign-up");
  });

  await check("rejects a known disposable email domain", async () => {
    await submitSignup("diary-phase-one@mailinator.com", replacement);
    await expect(page.getByText(/disposable|email address.*(not allowed|not supported)/i).first()).toBeVisible();
    assert.equal(new URL(page.url()).pathname, "/sign-up");
  });

  await check("email signup checks keyboard focus, an incorrect code, resend, and diary access", async () => {
    await submitSignup(email, password);
    await expect(page.getByRole("textbox", { name: /verification code/i })).toBeVisible();
    for (const [size, viewport] of Object.entries(viewports)) {
      await page.setViewportSize(viewport);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await screenshot(`verification-${size}`);
    }
    const pending = await context.request.get("/entries", { maxRedirects: 0 });
    assert.equal(pending.status(), 307);
    assert.equal(new URL(pending.headers().location, origin).pathname, "/login");

    const codeField = page.getByRole("textbox", { name: /verification code/i });
    await expect(codeField).toBeFocused();
    await enterCode("000000");
    await expect(page.getByText(/incorrect code|invalid code|code.*incorrect/i).first()).toBeVisible();
    await screenshot("verification-error-mobile");
    const resend = page.getByRole("button", { name: /resend/i });
    await expect(resend).toBeEnabled({ timeout: 40_000 });
    const resent = page.waitForResponse((response) => response.url().includes("/prepare_verification") && response.ok());
    await resend.click();
    await resent;

    await enterCode();
    await verifyEmptyDiary();
    await signOut();
  });

  await check("password sign-in", async () => {
    await signInWithPassword(page, password);
    await signOut();
  });

  await check("sign-out guards browser Back, refresh, and direct URLs", async () => {
    await page.goBack();
    await expect(page).toHaveURL(/\/login(?:[/?]|$)/);
    await expect(page.getByRole("heading", { name: emptyHeading })).toHaveCount(0);
    await page.reload();
    await expect(page).toHaveURL(/\/login(?:[/?]|$)/);
    await page.goto("/entries/fictional");
    await expect(page).toHaveURL(/\/login$/);
  });

  const recovered = await browserContext();
  const recoveredPage = await recovered.newPage();
  await check("password recovery", async () => {
    await page.goto("/login");
    await page.locator('input[name="identifier"]').fill(email);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByText(/forgot password/i).click();
    const prepared = page.waitForResponse((response) => response.url().includes("/prepare_first_factor") && response.ok());
    await page.getByText("Reset your password", { exact: true }).click();
    await prepared;
    await enterCode();
    await page.locator('input[name="password"]').fill(replacement);
    await page.locator('input[name="confirmPassword"]').fill(replacement);
    await page.getByRole("button", { name: /reset password|continue/i }).last().click();
    await expect(page).toHaveURL(/\/(?:entries|login\/reset-password-success)(?:[/?]|$)/);
    await signInWithPassword(recoveredPage, replacement);
  });

  await check("revoked session loses access when its token expires", async () => {
    try {
      await recoveredPage.waitForFunction(() => window.Clerk?.session?.id, undefined, { timeout: 10_000 });
      const session = await recoveredPage.evaluate(() => ({
        id: window.Clerk.session.id,
        email: window.Clerk.user.primaryEmailAddress.emailAddress,
      }));
      assert.equal(session.email, email);
      await clerk(`sessions/${session.id}/revoke`, "POST");

      await expect.poll(async () => {
        await recoveredPage.goto("/entries", { timeout: 15_000 });
        return new URL(recoveredPage.url()).pathname;
      }, { timeout: 80_000, intervals: [1000, 5000] }).toBe("/login");
      await expect(recoveredPage.getByRole("heading", { name: emptyHeading })).toHaveCount(0);
    } finally {
      await recovered.close();
    }
  });

  await check("Google button reaches the Google OAuth provider", async () => {
    const fresh = await browserContext();
    try {
      const target = await fresh.newPage();
      await target.goto("/login");
      await Promise.all([
        fresh.waitForEvent("request", {
          predicate: (request) => new URL(request.url()).hostname === "accounts.google.com",
          timeout: 15_000,
        }),
        target.getByRole("button", { name: /google/i }).click(),
      ]);
    } finally {
      await fresh.close();
    }
  });

  await check("Clerk instance enforces the eight-character minimum and no character classes", async () => {
    const response = await fetch(`https://${frontend}/v1/environment`, { signal: AbortSignal.timeout(15_000) });
    assert(response.ok);
    const { user_settings: { password_settings: settings } } = await response.json();
    assert.equal(settings.min_length, 8);
    for (const rule of ["require_special_char", "require_numbers", "require_uppercase", "require_lowercase"]) {
      assert.equal(settings[rule], false);
    }
  });
}

try {
  await check("signed-out redirect and private APIs", async () => {
    for (const path of ["/entries", "/entries/fictional", "/settings"]) {
      const response = await context.request.get(path, { maxRedirects: 0 });
      assert.equal(response.status(), 307);
      assert.equal(new URL(response.headers().location, origin).pathname, "/login");
      assert.match(response.headers()["cache-control"], /private, no-store/);
    }
    for (const path of ["/api/export", "/api/wallpaper"]) {
      const response = await context.request.get(path);
      assert.equal(response.status(), 401);
      assert.match(response.headers()["cache-control"], /private, no-store/);
    }
  });

  if (dataCheck) {
    await check("Clerk-backed diary data and isolation", async () => {
      await submitSignup(email, password);
      await enterCode();
      await verifyEmptyDiary();
      await screenshot("empty-diary-desktop");
      await page.setViewportSize(viewports.mobile);
      await screenshot("empty-diary-mobile");
      await page.setViewportSize(viewports.desktop);
      await verifySignedInData();
      await signOut();
      assert.equal((await context.request.get("/api/export")).status(), 401);
    });
  } else {
    await verifyAuthExperience();
  }
} finally {
  await browser.close();
  for (const address of dataCheck ? [email, otherEmail] : [email]) {
    const users = await clerk(`users?email_address=${encodeURIComponent(address)}`);
    for (const user of users) await clerk(`users/${user.id}`, "DELETE");
  }
}

if (checks.length) process.exitCode = 1;
