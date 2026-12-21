import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test as base, type Locator, type Page, type Route, type TestInfo } from "@playwright/test";
import type { useClerk } from "@clerk/nextjs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { clerk, installTestingToken, localSupabase } from "./clerk-test.mjs";
import type { Database } from "../lib/database.types";

type Diary = { id: string; client: SupabaseClient<Database>; signIn: () => Promise<void> };

declare global {
  interface Window { Clerk?: ReturnType<typeof useClerk> }
}

const test = base.extend<{ diary: Diary }>({
  diary: async ({ page, context }, run) => {
    const { url, key } = localSupabase();
    const email = `diary-${randomUUID()}+clerk_test@example.com`;
    const password = randomBytes(20).toString("hex");
    const { token } = await clerk("testing_tokens", "POST");
    await installTestingToken(context, token);
    let id: string | undefined;
    let client: SupabaseClient<Database> | undefined;

    async function signIn() {
      const signup = !id;
      await page.goto(signup ? "/sign-up" : "/login");
      await page.locator(signup ? 'input[name="emailAddress"]' : 'input[name="identifier"]').fill(email);
      await page.locator('input[name="password"]').fill(password);
      const preparation = signup ? "/prepare_verification" : "/prepare_second_factor";
      const prepared = page.waitForResponse((response) => new URL(response.url()).pathname.endsWith(preparation)
        && response.ok(), { timeout: 15_000 }).then(() => true, () => false);
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      const code = page.getByRole("textbox", { name: /verification code/i });
      await expect(page.getByRole("heading", { name: /A quiet place to write|Choose an entry/ }).or(code))
        .toBeVisible();
      if (await code.isVisible()) {
        expect(await prepared, "Clerk prepared the verification code").toBe(true);
        await code.fill("");
        await code.pressSequentially("424242");
      }
      await expect(page).toHaveURL(/\/entries$/);
      const actor = await page.waitForFunction(() => window.Clerk?.user?.id);
      id = await actor.jsonValue() as string;
      client ??= createClient<Database>(url, key, {
        accessToken: () => page.evaluate(async () => (await window.Clerk?.session?.getToken()) ?? null),
      });
    }

    try {
      await run({ get id() { return id!; }, get client() { return client!; }, signIn });
    } finally {
      try {
        if (id && client && await page.evaluate(() => Boolean(window.Clerk?.session))) {
          const { data, error } = await client.from("user_preferences").select("background_path").maybeSingle();
          expect(error).toBeNull();
          const bucket = client.storage.from("diary-backgrounds");
          if (data?.background_path) expect((await bucket.remove([data.background_path])).error).toBeNull();
          expect((await client.from("user_preferences").delete().eq("user_id", id)).error).toBeNull();
          expect((await client.from("entries").delete().eq("user_id", id)).error).toBeNull();
        }
      } finally {
        const users = id ? [{ id }] : await clerk(`users?email_address=${encodeURIComponent(email)}`);
        for (const user of users) await clerk(`users/${user.id}`, "DELETE");
      }
    }
  },
});

async function seedEntries({ client, id }: Diary, count: number) {
  const entries = Array.from({ length: count }, (_, index) => {
    const number = index + 1;
    const text = `Export sample ${number}`;
    return {
      id: randomUUID(),
      user_id: id,
      title: text,
      entry_date: number <= 21
        ? `2026-01-${String(number).padStart(2, "0")}`
        : `2026-02-${String(number - 21).padStart(2, "0")}`,
      content_text: text,
      content: { type: "doc", content: [{ type: "paragraph", content: [
        { type: "text", text, marks: [{ type: "bold" }] },
      ] }] },
    };
  });
  expect((await client.from("entries").insert(entries)).error).toBeNull();
  return entries.map(({ id }) => id);
}

function screenshot(page: Page, testInfo: TestInfo, name: string) {
  return page.screenshot({
    path: testInfo.outputPath(name),
    caret: "initial",
    style: "nextjs-portal { display: none; }",
  });
}

function expectPrivateWallpaper(locator: Locator) {
  return expect.poll(() => locator.evaluate((element) =>
    getComputedStyle(element).backgroundImage.includes("/diary-backgrounds/"))).toBe(true);
}

async function chooseProfileAction(scope: Page | Locator, name: "Settings" | "Trash" | "Sign out") {
  await scope.getByLabel("Profile menu", { exact: true }).filter({ visible: true }).click();
  await scope.getByRole(name === "Sign out" ? "button" : "link", { name, exact: true }).click();
}

test("continues the most recently edited entry from the diary home", async ({ page, diary }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await diary.signIn();
  const home = page.getByRole("main");
  const resume = home.getByRole("link", { name: "Continue writing" });
  await expect(resume).toHaveCount(0);

  const [oldest] = await seedEntries(diary, 31);
  await page.goto(`/entries/${oldest}`);
  await page.getByRole("textbox", { name: "Entry title" }).fill("A backdated entry revisited");
  await page.getByRole("link", { name: "Daytrace", exact: true }).click();

  await expect(page).toHaveURL(/\/entries$/);
  await expect(resume).toHaveAttribute("href", `/entries/${oldest}`);
  await expect(home.getByText("A backdated entry revisited", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Entry list" }).getByText("A backdated entry revisited")).toHaveCount(0);
  await screenshot(page, testInfo, "diary-home-desktop.png");

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(resume).toBeInViewport();
  await expect(home.getByRole("button", { name: "New entry" })).toBeInViewport();
  await screenshot(page, testInfo, "diary-home-mobile.png");
  await resume.click();
  await expect(page).toHaveURL(new RegExp(`/entries/${oldest}$`));
  await expect(page.getByRole("textbox", { name: "Entry title" })).toHaveValue("A backdated entry revisited");

  await page.getByRole("button", { name: "Entries", exact: true }).click();
  await page.getByRole("link", { name: "Daytrace", exact: true }).click();
  await home.getByRole("button", { name: "New entry" }).click();
  await expect(page.getByRole("textbox", { name: "Entry title" })).toBeFocused();
  await expect(page.getByRole("textbox", { name: "Entry title" })).toHaveValue("");
});

test("writes and exports a diary entry and switches workspace layouts", async ({ page, diary }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const testTitle = `A fictional diary entry ${randomUUID().slice(0, 8)}`;
  await page.goto("/entries");
  await expect(page).toHaveURL(/\/login$/);
  expect((await page.request.get("/api/export")).status()).toBe(401);
  await diary.signIn();
  await seedEntries(diary, 31);
  await page.reload();

  const navigation = page.getByRole("complementary", { name: "Diary navigation" });
  await expect(navigation.getByRole("link", { name: "Settings", exact: true })).toBeHidden();
  await expect(navigation.getByRole("link", { name: "Trash", exact: true })).toBeHidden();
  await chooseProfileAction(navigation, "Settings");
  const wallpaperInput = page.getByLabel("Wallpaper image");
  const wallpaperAlert = page.getByRole("alert").filter({ hasText: "Choose an image under 2 MB." });
  await wallpaperInput.setInputFiles({ name: "test.png", mimeType: "image/png", buffer: Buffer.alloc(2_000_000) });
  await expect(wallpaperAlert).toBeVisible();
  await expect(wallpaperInput).toHaveValue("");
  await wallpaperInput.setInputFiles({ name: "test.png", mimeType: "image/png", buffer: Buffer.alloc(1_999_999) });
  await expect(wallpaperAlert).toHaveCount(0);
  await expect(wallpaperInput).toHaveValue(/test\.png$/);
  await navigation.getByRole("link", { name: "Daytrace", exact: true }).click();

  const entryList = page.getByRole("region", { name: "Entry list" });
  await navigation.getByRole("button", { name: "New entry" }).click();
  await expect(page).toHaveURL(/\/entries\/[\da-f-]+$/);
  const title = page.getByRole("textbox", { name: "Entry title" });
  const body = page.getByLabel("Diary content");
  const entryDate = page.locator("time.entry-date");
  await expect(entryDate).toHaveAttribute("datetime", /^\d{4}-\d{2}-\d{2}$/);
  const originalDate = (await entryDate.getAttribute("datetime"))!;
  await expect(page.getByLabel("Diary date")).toHaveCount(0);
  await expect(title).toBeFocused();
  await title.fill(testTitle);
  await body.fill("The diary saved these words.");
  const alignment = page.getByRole("group", { name: "Text alignment" });
  await expect(alignment.getByRole("button", { name: "Align left" })).toHaveAttribute("aria-pressed", "true");
  for (const [label, value] of [["Align center", "center"], ["Align right", "right"], ["Align left", "left"]]) {
    await alignment.getByRole("button", { name: label }).click();
    await expect(body.locator("p")).toHaveCSS("text-align", value);
    await expect(alignment.getByRole("button", { name: label })).toHaveAttribute("aria-pressed", "true");
  }
  await page.getByLabel("Paragraph style").selectOption("2");
  await body.press("End");
  await body.press("Shift+Home");
  await page.getByRole("button", { name: "Bold", exact: true }).click();
  await expect(body.locator("h2 strong")).toHaveText("The diary saved these words.");
  await page.getByRole("button", { name: "Italic", exact: true }).click();
  await expect(body.locator("h2 em")).toHaveText("The diary saved these words.");
  await page.getByRole("button", { name: "Strikethrough", exact: true }).click();
  await expect(body.locator("h2 s")).toHaveText("The diary saved these words.");
  await alignment.getByRole("button", { name: "Align right" }).click();
  await expect(body.locator("h2")).toHaveCSS("text-align", "right");
  await body.press("End");
  await page.getByRole("button", { name: "Clear formatting" }).click();
  await expect(body.locator("p").first()).toHaveText("The diary saved these words.");
  await expect(body.locator("p").first()).toHaveCSS("text-align", "left");
  await expect(body.locator("s, strong, em")).toHaveCount(0);
  await page.getByRole("button", { name: "Bulleted list", exact: true }).click();
  await expect(body.locator("ul li")).toHaveText("The diary saved these words.");
  await page.getByRole("button", { name: "Numbered list", exact: true }).click();
  await expect(body.locator("ol li")).toHaveText("The diary saved these words.");
  await page.getByRole("button", { name: "Clear formatting" }).click();
  await expect(body.locator("ul, ol")).toHaveCount(0);
  await page.getByRole("button", { name: "Quote", exact: true }).click();
  await expect(body.locator("blockquote")).toHaveText("The diary saved these words.");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(body.locator("blockquote")).toHaveCount(0);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(body.locator("blockquote")).toHaveText("The diary saved these words.");
  await page.getByRole("button", { name: "Clear formatting" }).click();
  await page.getByLabel("Paragraph style").selectOption("2");
  await body.press("End");
  await body.press("Shift+Home");
  await page.getByRole("button", { name: "Strikethrough", exact: true }).click();
  await alignment.getByRole("button", { name: "Justify" }).click();
  await body.press("End");
  await page.getByRole("button", { name: "Insert divider" }).click();
  await page.keyboard.press("Control+s");
  const saveStatus = page.getByRole("article", { name: "Writing workspace" }).getByRole("status");
  await expect(saveStatus).toHaveText("All changes saved");
  await page.reload();
  await expect(title).toHaveValue(testTitle);
  await expect(entryDate).toHaveAttribute("datetime", originalDate);
  await expect(body.locator("h2 s")).toHaveText("The diary saved these words.");
  await expect(body.locator("h2")).toHaveCSS("text-align", "justify");
  await expect(body.locator("hr")).toHaveCount(1);

  await expect(entryList.getByRole("heading", { name: "February 2026" })).toBeVisible();
  const february = entryList.getByRole("button", { name: "February 2026" });
  const january = entryList.getByRole("button", { name: "January 2026" });
  const februaryEntry = entryList.getByRole("link", { name: /Export sample 31/ });
  const januaryEntry = entryList.getByRole("link", { name: /Export sample 21/ });
  await expect(february).toHaveAttribute("aria-expanded", "false");
  await expect(februaryEntry).toBeHidden();
  await february.press("Space");
  await expect(february).toHaveAttribute("aria-expanded", "true");
  await expect(februaryEntry).toBeVisible();
  await expect(januaryEntry).toBeHidden();
  await january.click();
  await expect(januaryEntry).toBeVisible();
  await february.click();
  await expect(februaryEntry).toBeHidden();
  await expect(januaryEntry).toBeVisible();
  const selected = entryList.getByRole("link", { name: new RegExp(testTitle) });
  await expect(selected.locator("time")).toBeVisible();
  await expect(selected).not.toContainText("The diary saved these words.");
  await navigation.getByRole("link", { name: "Next", exact: true }).click();
  await expect(page).toHaveURL(/\/entries\/[\da-f-]+\?page=2$/);
  await expect(selected).toHaveAttribute("aria-current", "page");
  await expect(selected).toBeInViewport();
  await expect(title).toHaveValue(testTitle);
  await navigation.getByRole("link", { name: "Previous", exact: true }).click();
  await expect(page).toHaveURL(/\?page=1$/);

  const search = navigation.getByRole("searchbox", { name: "Search entries" });
  await search.fill("Export sample 31");
  await expect(februaryEntry).toBeVisible();
  await search.fill("no matching entry");
  await expect(page).toHaveURL(/\/entries\/[\da-f-]+\?q=no\+matching\+entry$/);
  await expect(search).toBeFocused();
  await expect(title).toHaveValue(testTitle);
  await expect(entryList.getByRole("link", { name: new RegExp(testTitle) })).toHaveAttribute("aria-current", "page");
  await expect(entryList.getByRole("status")).toHaveText("No entries match your search.");
  await entryList.getByRole("link", { name: "Clear search" }).click();
  await expect(page).toHaveURL(/\/entries\/[\da-f-]+$/);
  await expect(search).toBeFocused();
  await expect(body).toHaveAttribute("contenteditable", "true");

  await body.press("Control+End");
  await page.keyboard.insertText(Array.from({ length: 32 }, (_, i) => `Notebook paragraph ${i + 1}.\n\n`).join(""));
  await expect(body).toContainText("Notebook paragraph 32.");
  await page.keyboard.press("Control+s");
  await expect(page.getByText("All changes saved")).toBeVisible();
  const paper = page.locator(".editor-paper");
  await paper.evaluate((element) => { element.scrollTop = 0; });
  await screenshot(page, testInfo, "notebook-desktop.png");
  await paper.evaluate((element) => { element.scrollTop = 200; });
  await page.keyboard.press("Control+Shift+F");
  await expect(navigation).toBeHidden();
  await expect(entryList).toBeHidden();
  await expect(page.locator(".diary-workspace-tools")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Exit focus mode" })).toBeVisible();
  await expect.poll(() => paper.evaluate((element) => element.scrollTop)).toBe(200);
  await paper.evaluate((element) => { element.scrollTop = 0; });
  await screenshot(page, testInfo, "notebook-focused.png");
  await paper.evaluate((element) => { element.scrollTop = 200; });
  await page.keyboard.press("Escape");
  await expect(navigation).toBeVisible();
  await expect(entryList).toBeVisible();
  await expect(body).toContainText("Notebook paragraph 32.");
  await expect.poll(() => paper.evaluate((element) => element.scrollTop)).toBe(200);

  await page.setViewportSize({ width: 320, height: 844 });
  const format = page.getByRole("button", { name: "Format", exact: true });
  await expect(format).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByLabel("Paragraph style")).toBeHidden();
  await expect(page.getByRole("button", { name: "Bold", exact: true })).toBeVisible();
  await screenshot(page, testInfo, "notebook-mobile-compact.png");
  await format.click();
  await expect(page.getByLabel("Paragraph style")).toBeVisible();
  await expect(alignment.getByRole("button", { name: "Justify" })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "Clear formatting" })).toBeInViewport({ ratio: 1 });
  await screenshot(page, testInfo, "notebook-mobile-format.png");
  await page.getByLabel("Paragraph style").focus();
  await page.keyboard.press("Escape");
  await expect(format).toBeFocused();
  await expect(page.getByLabel("Paragraph style")).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await body.press("Control+End");
  await paper.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  const paperPosition = () => paper.evaluate((element) => ({ height: element.clientHeight, scroll: element.scrollTop }));
  const saveStatusRightOffset = () => saveStatus.evaluate((element) => {
    const footer = element.closest("footer")!;
    return Math.abs(footer.getBoundingClientRect().right - element.getBoundingClientRect().right
      - Number.parseFloat(getComputedStyle(footer).paddingRight));
  });
  const savedPosition = await paperPosition();
  const entryUrl = page.url();
  const saveGate = Promise.withResolvers<void>();
  const holdSave = async (route: Route) => {
    if (route.request().method() === "POST") await saveGate.promise;
    await route.fallback();
  };
  await page.route(entryUrl, holdSave);
  try {
    await page.keyboard.insertText("Save layout check.");
    await expect(saveStatus).toHaveText("Unsaved changes");
    const statusOffset = await saveStatus.evaluate((element) => {
      const status = element.getBoundingClientRect();
      const footer = element.closest("footer")!.getBoundingClientRect();
      return Math.abs(status.x + status.width / 2 - (footer.x + footer.width / 2));
    });
    expect(statusOffset).toBeLessThan(1);
    await expect(page.getByRole("button", { name: "Save now" })).toHaveCSS("text-decoration-line", "none");
    expect(await paperPosition()).toEqual(savedPosition);
    await expect(saveStatus).toHaveText("Saving…");
    expect(await saveStatusRightOffset()).toBeLessThan(1);
    expect(await paperPosition()).toEqual(savedPosition);
  } finally {
    saveGate.resolve();
    await page.unroute(entryUrl, holdSave);
  }
  await expect(saveStatus).toHaveText("All changes saved");
  expect(await saveStatusRightOffset()).toBeLessThan(1);
  expect(await paperPosition()).toEqual(savedPosition);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Entries", exact: true }).click();
  const drawer = page.getByRole("dialog", { name: "Diary and entries" });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("link", { name: new RegExp(testTitle) })).toBeVisible();
  const mobileFebruary = drawer.getByRole("button", { name: "February 2026" });
  await expect(mobileFebruary).toHaveAttribute("aria-expanded", "false");
  await mobileFebruary.click();
  await expect(drawer.getByRole("link", { name: /Export sample 31/ })).toBeVisible();
  const mobileSearch = drawer.getByRole("searchbox", { name: "Search entries" });
  await mobileSearch.fill("no matching entry");
  await drawer.getByRole("region", { name: "Entry list" }).getByRole("link", { name: "Clear search" }).click();
  await expect(page).toHaveURL(/\/entries\/[\da-f-]+$/);
  await expect(mobileSearch).toHaveValue("");
  await expect(mobileSearch).toBeFocused();
  await expect(drawer).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.getByRole("button", { name: "Entries", exact: true }).click();
  await chooseProfileAction(drawer, "Settings");
  const downloading = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export diary (JSON)", exact: true }).click();
  const file = await downloading;
  expect(file.suggestedFilename()).toBe("daytrace.json");
  const downloaded = JSON.parse(await readFile((await file.path())!, "utf8"));
  const exported = await page.request.get("/api/export");
  expect(exported.ok()).toBe(true);
  expect(exported.headers()["content-disposition"]).toContain("daytrace.json");
  expect(exported.headers()["cache-control"]).toContain("private, no-store");
  const exportedDiary = await exported.json();
  expect(downloaded.entries).toEqual(exportedDiary.entries);
  expect(downloaded).toMatchObject({
    version: 1, entries: expect.arrayContaining([expect.objectContaining({ title: testTitle })]),
  });
  expect(downloaded.entries).toHaveLength(32);
  expect(new Set(downloaded.entries.map(({ id }: { id: string }) => id)).size).toBe(32);
  for (let number = 1; number <= 31; number++) {
    const text = `Export sample ${number}`;
    const entry = downloaded.entries.find(({ title }: { title: string }) => title === text);
    expect(entry).toMatchObject({
      entry_date: number <= 21
        ? `2026-01-${String(number).padStart(2, "0")}`
        : `2026-02-${String(number - 21).padStart(2, "0")}`,
      content: { type: "doc", content: [{ type: "paragraph", content: [
        { type: "text", text, marks: [{ type: "bold" }] },
      ] }] },
    });
  }
  expect(Object.keys(downloaded).sort()).toEqual(["entries", "exportedAt", "preferences", "version"]);
  expect(Object.keys(downloaded.entries[0]).sort()).toEqual([
    "content", "content_text", "created_at", "deleted_at", "entry_date", "id", "title", "updated_at",
  ]);
  expect(downloaded.entries.every(({ deleted_at }: { deleted_at: string | null }) => deleted_at === null)).toBe(true);
});

test("creates the first entry and restores it from Trash on desktop and mobile", async ({ page, diary }, testInfo) => {
  for (const [device, width, height] of [["desktop", 1440, 900], ["mobile", 390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await diary.signIn();
    await expect(page.getByRole("heading", { name: "A quiet place to write" })).toBeVisible();
    const illustration = page.getByRole("img", { name: "A fountain pen writing in an open diary" });
    await expect(illustration).toBeVisible();
    await expect.poll(() => illustration.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(480);
    const create = page.getByRole("button", { name: "New entry", exact: true });
    await expect(create).toHaveCount(1);
    await screenshot(page, testInfo, `empty-${device}.png`);
    await create.click();
    const title = page.getByRole("textbox", { name: "Entry title" });
    await expect(title).toBeFocused();
    await expect(page.getByText("Start writing…", { exact: true })).toBeVisible();
    const readEntries = async () => {
      let entries: { deleted_at: string | null }[] = [];
      await expect.poll(async () => {
        const response = await page.request.get("/api/export", { maxRetries: 2 });
        if (response.status() === 401) {
          await page.evaluate(async () => { await window.Clerk?.session?.getToken({ skipCache: true }); });
        }
        if (response.ok()) entries = (await response.json()).entries;
        return response.status();
      }).toBe(200);
      return entries;
    };
    expect(await readEntries()).toHaveLength(1);
    const entryTitle = device === "mobile"
      ? "The first page of a new notebook with a title long enough to wrap"
      : "The first page";
    const initialHeight = (await title.boundingBox())!.height;
    await title.fill(entryTitle);
    if (device === "mobile") expect((await title.boundingBox())!.height).toBeGreaterThan(initialHeight);
    const body = page.getByLabel("Diary content");
    await title.press("Enter");
    await expect(body).toBeFocused();
    await expect(title).toHaveValue(entryTitle);
    await body.fill("A new notebook begins here.");
    await expect(page.getByText("Start writing…", { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Save now" }).click();
    await expect(page.getByText("All changes saved")).toBeVisible();
    await page.reload();
    await expect(title).toHaveValue(entryTitle);
    await expect(page.getByLabel("Diary content")).toHaveText("A new notebook begins here.");
    await expect(page.getByText("5 words", { exact: true })).toBeVisible();
    await screenshot(page, testInfo, `first-entry-${device}.png`);
    const entryUrl = page.url();
    if (device === "mobile") await page.getByRole("button", { name: "Entries", exact: true }).click();
    await chooseProfileAction(page, "Sign out");
    await expect(page).toHaveURL(/\/login$/);
    await page.goto(entryUrl);
    await expect(page).toHaveURL(/\/login$/);
    expect((await page.request.get("/api/export")).status()).toBe(401);
    await diary.signIn();
    await page.goto(entryUrl);
    await expect(title).toHaveValue(entryTitle);
    async function openEntryMenu() {
      if (device === "mobile") await page.getByRole("button", { name: "Entries", exact: true }).click();
      await page.locator(".diary-entry-active:visible").getByTitle("Entry menu", { exact: true }).click();
    }
    await openEntryMenu();
    await page.getByRole("button", { name: "Rename entry", exact: true }).click();
    await expect(title).toBeFocused();
    if (device === "desktop") {
      await expect.poll(() => title.evaluate((element: HTMLTextAreaElement) => element.selectionEnd)).toBe(entryTitle.length);
    }
    await title.fill("The renamed page");
    await title.press("Control+s");
    await expect(page.getByText("All changes saved")).toBeVisible();
    await page.reload();
    await expect(title).toHaveValue("The renamed page");
    await openEntryMenu();
    await page.locator(".diary-entry-active:visible").getByRole("button", { name: "Move to Trash" }).click();
    const confirmation = page.getByRole("dialog", { name: "Move this entry to Trash?" });
    await confirmation.getByRole("button", { name: "Cancel" }).click();
    expect(await readEntries()).toHaveLength(1);
    const move = page.getByRole("article", { name: "Writing workspace" }).getByTitle("Move to Trash", { exact: true });
    await page.getByLabel("Diary content").fill("This edit must survive the move.");
    await move.click();
    await confirmation.getByRole("button", { name: "Move to Trash" }).click();
    await expect(page).toHaveURL(/\/entries$/);
    const undo = page.locator(".trash-notice").getByRole("button", { name: "Undo" });
    await undo.click();
    await expect.poll(async () => (await readEntries())[0]?.deleted_at).toBe(null);
    await page.goto(entryUrl);
    await expect(page.getByLabel("Diary content")).toHaveText("This edit must survive the move.");

    await move.click();
    await confirmation.getByRole("button", { name: "Move to Trash" }).click();
    await expect(page).toHaveURL(/\/entries$/);
    expect((await readEntries())[0].deleted_at).toEqual(expect.any(String));
    await page.goto(entryUrl);
    await expect(page.getByRole("textbox", { name: "Entry title" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "404", exact: true })).toBeVisible();
    await page.goto("/entries?q=renamed");
    await expect(page.getByRole("region", { name: "Entry list" }).getByText("The renamed page")).toHaveCount(0);
    if (device === "mobile") await page.getByRole("button", { name: "Entries", exact: true }).click();
    await chooseProfileAction(page, "Trash");
    await expect(page).toHaveURL(/\/trash$/);
    const trashed = page.getByRole("main").getByRole("listitem").filter({ hasText: "The renamed page" });
    await expect(trashed).toBeVisible();
    await screenshot(page, testInfo, `trash-${device}.png`);
    await trashed.getByRole("button", { name: "Restore", exact: true }).click();
    await expect(trashed).toHaveCount(0);
    await page.goto(entryUrl);
    await expect(page.getByLabel("Diary content")).toHaveText("This edit must survive the move.");
    await move.click();
    await confirmation.getByRole("button", { name: "Move to Trash" }).click();
    await expect(page).toHaveURL(/\/entries$/);
    await page.goto("/trash");
    await trashed.getByRole("button", { name: "Delete permanently" }).click();
    await page.getByRole("dialog", { name: "Permanently delete this entry?" })
      .getByRole("button", { name: "Delete permanently" }).click();
    await expect(trashed).toHaveCount(0);
    expect(await readEntries()).toHaveLength(0);
    if (device === "desktop") {
      await chooseProfileAction(page, "Sign out");
      await expect(page).toHaveURL(/\/login$/);
    }
  }
});

test("corrects completed words and keeps spelling hints out of saved text", async ({ page, diary }) => {
  await diary.signIn();
  const [id] = await seedEntries(diary, 1);
  await page.goto("/entries/" + id);
  const body = page.getByLabel("Diary content");
  await body.click();
  await body.press("End");
  await body.pressSequentially(" teh ");
  await expect(body).toHaveText("Export sample 1 the");
  await body.press("Backspace");
  await expect(body).toHaveText("Export sample 1 teh");
  await body.pressSequentially(" Teh, recieve");
  await body.press("Enter");
  await expect(body.locator("p").first()).toHaveText("Export sample 1 teh The, receive");
  await body.press("Control+a");
  await body.pressSequentially("Beutiful resturant mesage happyness breakfest ");
  await expect(body).toHaveText("Beautiful restaurant message happiness breakfast");
  await body.press("Backspace");
  await expect(body).toHaveText("Beautiful restaurant message happiness breakfest");
  // Existing text should get suggestions without automatic rewriting.
  await body.fill("Colour color beutiful ");
  const mark = body.locator(".misspelling");
  await expect(mark).toHaveText("beutiful");
  await mark.click();
  await page.getByRole("button", { name: "beautiful", exact: true }).click();
  await expect(mark).toHaveCount(0);
  await body.press("End");
  await body.pressSequentially(" zzzexample ");
  await expect(mark).toHaveText("zzzexample");
  await mark.click();
  await page.getByRole("button", { name: "Ignore for session" }).click();
  await expect(mark).toHaveCount(0);
  await body.press("Control+s");
  await expect(page.getByRole("article", { name: "Writing workspace" }).getByRole("status")).toHaveText("All changes saved");
  const { data, error } = await diary.client.from("entries").select("content,revision").eq("id", id).single();
  expect(error).toBeNull();
  expect(JSON.stringify(data?.content)).not.toContain("misspelling");
  await page.reload();
  await expect(body).toHaveText("Colour color beautiful zzzexample");
  await expect(mark).toHaveText("zzzexample");
  await page.waitForFunction(() => Boolean(window.Clerk?.session));
  const { data: reloaded, error: reloadError } = await diary.client.from("entries").select("revision").eq("id", id).single();
  expect(reloadError).toBeNull();
  expect(reloaded?.revision).toBe(data?.revision);
  await page.setViewportSize({ width: 390, height: 800 });
  await mark.click();
  await expect(page.getByRole("button", { name: "Ignore for session" })).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(body).toBeFocused();
  await body.press("End");
  await body.press("ArrowLeft");
  await body.press("Alt+ArrowDown");
  await expect(page.getByRole("button", { name: "Ignore for session" })).toBeVisible();
  await page.keyboard.press("Escape");
});

test("ranks suggestions per sentence and leaves valid alternatives alone", async ({ page, diary }) => {
  await diary.signIn();
  const [id] = await seedEntries(diary, 1);
  await page.goto("/entries/" + id);
  const body = page.getByLabel("Diary content");
  const marks = body.locator(".misspelling");
  await body.fill("I haved lunch yesterday. I haved already eaten. Dear dairy, I visited a dairy farm.");
  await expect(marks).toHaveText(["haved", "haved", "dairy"]);
  for (const [index, expected] of ["had", "have", "diary"].entries()) {
    await marks.first().click();
    const menu = page.getByRole("group", { name: /Spelling for/ });
    const first = menu.getByRole("button").first();
    await expect(first).toHaveText(expected);
    await first.click();
    await expect(marks).toHaveCount(2 - index);
  }
  await expect(marks).toHaveCount(0);
  await expect(body).toHaveText("I had lunch yesterday. I have already eaten. Dear diary, I visited a dairy farm.");
  await body.fill("I visited a dairy farm. Dear dairy,");
  await expect(marks).toHaveText(["dairy"]);
  await body.fill("I visited a dairy farm. Fresh dairy products.");
  await expect(marks).toHaveCount(0);
});

test("reuses local dictionaries when switching entries", async ({ page, diary }) => {
  await diary.signIn();
  const [first, second] = await seedEntries(diary, 2);
  const downloads: string[] = [];
  await page.route("**/dictionaries/**", route => {
    downloads.push(new URL(route.request().url()).pathname);
    return route.continue();
  });
  await page.goto(`/entries/${first}`);
  const body = page.getByLabel("Diary content");
  await body.fill("A fictional speling mistake.");
  await expect(body.locator(".misspelling")).toHaveText("speling");
  expect(downloads).toHaveLength(4);

  await page.getByRole("link", { name: /Export sample 2/ }).click();
  await expect(page).toHaveURL(new RegExp(`/entries/${second}$`));
  const refreshes: string[] = [];
  page.on("request", request => {
    if (request.method() === "GET" && request.headers().rsc &&
        new URL(request.url()).pathname === `/entries/${second}`) refreshes.push(request.url());
  });
  await body.fill("Another fictional speling mistake.");
  await expect(body.locator(".misspelling")).toHaveText("speling");
  expect(downloads).toHaveLength(4);
  await body.press("Control+s");
  await expect(page.getByRole("article", { name: "Writing workspace" }).getByRole("status")).toHaveText("All changes saved");
  expect(refreshes).toHaveLength(0);
});

test("retries local dictionaries and respects writing preferences", async ({ page, diary }) => {
  await diary.signIn();
  const [id] = await seedEntries(diary, 1);
  const url = "/entries/" + id;
  const downloads: string[] = [];
  let offline = true;
  await page.route("**/dictionaries/**", route => {
    const request = route.request();
    const address = new URL(request.url());
    expect(address.origin).toBe(new URL(page.url()).origin);
    expect(request.method()).toBe("GET");
    expect(request.postData()).toBeNull();
    expect(address.search).toBe("");
    downloads.push(address.pathname);
    return offline ? route.abort() : route.continue();
  });
  await page.goto(url);
  const body = page.getByLabel("Diary content");
  const retry = page.getByRole("button", { name: /Spellcheck unavailable/ });
  await expect(retry).toBeVisible();
  await body.click();
  await body.press("Control+a");
  await body.pressSequentially("teh beutiful speling ");
  await expect(body).toHaveText("the beautiful speling");
  offline = false;
  await retry.click();
  await expect(body.locator(".misspelling")).toHaveText("speling");
  await body.press("Control+s");
  await expect(page.getByRole("article", { name: "Writing workspace" }).getByRole("status")).toHaveText("All changes saved");
  await page.goto("/settings");
  for (const name of ["English spellcheck", "Auto-correct common typos"]) {
    const toggle = page.getByRole("checkbox", { name });
    await expect(toggle).toBeChecked();
    await toggle.uncheck();
  }
  downloads.length = 0;
  await page.goto(url);
  await body.click();
  await body.press("Control+a");
  await body.pressSequentially("teh beutiful ");
  await body.press("Control+s");
  await expect(page.getByRole("article", { name: "Writing workspace" }).getByRole("status")).toHaveText("All changes saved");
  await expect(body).toHaveText("teh beutiful");
  await expect(body.locator(".misspelling")).toHaveCount(0);
  expect(downloads).toEqual([]);
});

test("preserves the draft through a failed save, retry, and two-tab conflict", async ({ page, context, diary }, testInfo) => {
  await diary.signIn();
  const [entryId] = await seedEntries(diary, 2);
  await page.reload();
  const entries = page.getByRole("region", { name: "Entry list" });
  await entries.getByRole("link", { name: /Export sample 1/ }).click();
  await expect(page).toHaveURL(`/entries/${entryId}`);
  const entryUrl = page.url();
  const body = page.getByLabel("Diary content");
  const status = page.getByRole("article", { name: "Writing workspace" }).getByRole("status");
  const assertDownload = async (text: string) => {
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download draft" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("diary-draft.json");
    const draft = JSON.parse(await readFile((await file.path())!, "utf8"));
    expect(draft).toMatchObject({
      version: 1, content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] },
    });
  };
  const replaceDraftBody = async (text: string) => {
    await body.click();
    await page.keyboard.press("Control+a");
    await page.keyboard.insertText(text);
    await expect(body).toHaveText(text);
  };

  let fail = true;
  await page.route(entryUrl, (route) => fail && route.request().method() === "POST" ? route.abort() : route.continue());
  await replaceDraftBody("The draft survived a failed request.");
  await page.keyboard.press("Control+s");
  await expect(status).toContainText(/Connection lost|could not be saved/);
  const otherEntry = entries.getByRole("link", { name: /Export sample 2/ });
  const switchEntry = () => otherEntry.click();
  const openSettings = () => chooseProfileAction(page, "Settings");
  const signOut = () => chooseProfileAction(page, "Sign out");
  for (const navigate of [switchEntry, openSettings, signOut]) {
    await navigate();
    await expect(page.locator(".editor-footer").getByRole("alert")).toContainText("Resolve the unsaved changes");
    await expect(page).toHaveURL(entryUrl);
    await expect(body).toHaveText("The draft survived a failed request.");
    await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Download draft" })).toBeVisible();
  }
  await assertDownload("The draft survived a failed request.");
  await page.getByRole("button", { name: "Move to Trash", exact: true }).click();
  await page.getByRole("dialog", { name: "Move this entry to Trash?" })
    .getByRole("button", { name: "Move to Trash" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "before moving this entry to Trash" })).toBeVisible();
  await expect(page).toHaveURL(entryUrl);
  await expect(body).toHaveText("The draft survived a failed request.");
  await screenshot(page, testInfo, "save-recovery.png");
  fail = false;
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(status).toHaveText("All changes saved");
  await page.reload();
  await expect(body).toHaveText("The draft survived a failed request.");

  const otherPath = await otherEntry.getAttribute("href");
  expect(otherPath).toMatch(/^\/entries\//);
  for (const [navigate, expectedUrl, text] of [
    [switchEntry, otherPath!, "Saved before switching entries."],
    [openSettings, "/settings", "Saved before opening Settings."],
    [signOut, "/login", "Saved before signing out."],
  ] as const) {
    // Hold the save response so navigation can only succeed after it is acknowledged.
    let release!: () => void;
    let saving!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    const started = new Promise<void>((resolve) => { saving = resolve; });
    const holdSave = async (route: Route) => {
      if (route.request().method() !== "POST") return route.fallback();
      saving();
      await held;
      await route.fallback();
    };
    await page.route(entryUrl, holdSave);
    try {
      await replaceDraftBody(text);
      await navigate();
      expect(await Promise.race([started.then(() => true), page.waitForURL(expectedUrl).then(() => false)])).toBe(true);
      await expect(page).toHaveURL(entryUrl);
    } finally {
      release();
      await page.unroute(entryUrl, holdSave);
    }
    await expect(page).toHaveURL(expectedUrl);
    if (expectedUrl === "/login") {
      expect((await page.request.get("/api/export")).status()).toBe(401);
      await diary.signIn();
    }
    await page.goto(entryUrl);
    await expect(body).toHaveText(text);
  }

  const second = await context.newPage();
  await second.goto(entryUrl);
  await expect(second.getByLabel("Diary content")).toHaveText("Saved before signing out.");
  await second.getByRole("textbox", { name: "Entry title" }).fill("The other tab saved first");
  await second.keyboard.press("Control+s");
  await expect(second.getByRole("article", { name: "Writing workspace" }).getByRole("status"))
    .toHaveText("All changes saved");
  await page.bringToFront();
  await replaceDraftBody("The conflicting local draft.");
  await page.keyboard.press("Control+s");
  await expect(status).toHaveText("The saved version changed while you were editing.");
  await expect(body).toHaveText("The conflicting local draft.");
  await assertDownload("The conflicting local draft.");
  await page.getByRole("button", { name: "Reload saved version" }).click();
  const reload = page.getByRole("dialog", { name: "Reload the saved version?" });
  await expect(reload.getByRole("button", { name: "Download draft" })).toBeVisible();
  await reload.getByRole("button", { name: "Cancel" }).click();
  await expect(body).toHaveText("The conflicting local draft.");
  await page.getByRole("button", { name: "Reload saved version" }).click();
  await reload.getByRole("button", { name: "Discard draft and reload" }).click();
  await expect(page.getByRole("textbox", { name: "Entry title" })).toHaveValue("The other tab saved first");
  await expect(body).toHaveText("Saved before signing out.");
  await second.bringToFront();
  await second.reload();
  await expect(second.getByRole("textbox", { name: "Entry title" })).toHaveValue("The other tab saved first");
  await second.getByRole("button", { name: "Move to Trash", exact: true }).click();
  await second.getByRole("dialog", { name: "Move this entry to Trash?" })
    .getByRole("button", { name: "Move to Trash" }).click();
  await expect(second.getByText("Entry moved to Trash.", { exact: true })).toBeVisible();
  await expect(second).toHaveURL(otherPath!);
  await page.bringToFront();
  await replaceDraftBody("A stale tab must not overwrite a trashed entry.");
  await page.keyboard.press("Control+s");
  await expect(status).toHaveText("The saved version changed while you were editing.");
  await assertDownload("A stale tab must not overwrite a trashed entry.");
});

test("uploads, writes with, downloads, and removes a private wallpaper", async ({ page, diary }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4////fwAJ+wP9KobjigAAAABJRU5ErkJggg==", "base64");
  const downloadPath = "/api/wallpaper";
  expect((await page.request.get(downloadPath)).status()).toBe(401);
  await diary.signIn();
  await chooseProfileAction(page, "Settings");
  await expect(page).toHaveURL(/\/settings$/);
  expect((await page.request.get(downloadPath)).status()).toBe(404);

  const preview = page.locator(".wallpaper-preview");
  const save = page.getByRole("button", { name: "Save settings" });
  const remove = page.getByRole("button", { name: "Remove wallpaper" });
  await page.getByLabel("Wallpaper image").setInputFiles({ name: "test.png", mimeType: "image/png", buffer: png });
  await expect(preview).toHaveCSS("background-image", /blob:/);
  const fit = page.getByRole("combobox", { name: "Fit", exact: true });
  const position = page.getByRole("combobox", { name: "Position", exact: true });
  await fit.selectOption("contain");
  await position.selectOption("bottom");
  await save.click();
  await expect(page.getByRole("status").filter({ hasText: "Wallpaper settings saved." })).toBeVisible();
  await page.reload();
  await expectPrivateWallpaper(preview);
  await expect(fit).toHaveValue("contain");
  await expect(position).toHaveValue("bottom");
  await expect(page.getByRole("link", { name: "Download wallpaper" })).toHaveAttribute("href", downloadPath);

  await page.getByText("Golden hour", { exact: true }).click();
  await expect(preview).toHaveCSS("background-image", /golden-hour\.webp/);
  const wallpapersTab = page.getByRole("tab", { name: "Wallpapers", exact: true });
  const texturesTab = page.getByRole("tab", { name: "Paper textures" });
  await wallpapersTab.focus();
  await wallpapersTab.press("ArrowRight");
  await expect(texturesTab).toBeFocused();
  await expect(texturesTab).toHaveAttribute("aria-selected", "true");
  await page.getByText("Dotted", { exact: true }).click();
  await expect(preview).toHaveAttribute("data-paper-texture", "dotted");
  await save.click();
  await expect(page.getByText("Wallpaper settings saved.")).toBeVisible();
  await page.reload();
  await expect(preview).toHaveCSS("background-image", /golden-hour\.webp/);
  await expect(preview).toHaveAttribute("data-paper-texture", "dotted");
  expect((await page.request.get("/wallpapers/golden-hour.webp")).ok()).toBe(true);
  await expect(wallpapersTab).toBeVisible();
  await expect(preview).toHaveCSS("background-image", /golden-hour\.webp/);
  await screenshot(page, testInfo, "appearance-wallpapers.png");
  await texturesTab.click();
  await screenshot(page, testInfo, "appearance-textures.png");
  await wallpapersTab.click();
  await page.getByText("My upload", { exact: true }).click();
  await save.click();
  await expect(page.getByText("Wallpaper settings saved.")).toBeVisible();

  const download = await page.request.get(downloadPath, { maxRetries: 2 });
  expect(download.ok()).toBe(true);
  expect(download.headers()["content-disposition"]).toContain("wallpaper.png");
  expect(await download.body()).toEqual(png);

  await page.getByRole("button", { name: "New entry", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Entry title" })).toBeFocused();
  await page.getByRole("textbox", { name: "Entry title" }).fill("A notebook with a private wallpaper");
  const body = page.getByLabel("Diary content");
  await body.fill("This fictional entry uses a private image as its writing background. ".repeat(90));
  await expect(page.getByText("All changes saved")).toBeVisible();
  await expectPrivateWallpaper(page.locator(".editor-paper"));
  await expect(page.locator(".editor-paper")).toHaveAttribute("data-paper-texture", "dotted");
  await screenshot(page, testInfo, "wallpaper-desktop.png");
  const appearance = page.getByRole("button", { name: "Notebook appearance" });
  const picker = page.getByRole("dialog", { name: "Notebook appearance" });
  const source = picker.getByRole("combobox", { name: "Wallpaper", exact: true });
  const paper = page.locator(".editor-paper");
  await appearance.click();
  await source.selectOption("pressed-ferns");
  await expect(paper).toHaveCSS("background-image", /pressed-ferns\.webp/);
  await screenshot(page, testInfo, "quick-appearance-desktop.png");
  await picker.getByRole("button", { name: "Cancel" }).click();
  await expectPrivateWallpaper(paper);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectPrivateWallpaper(page.locator(".editor-paper"));
  await paper.evaluate((element) => { element.scrollTop = 360; });
  await expect.poll(() => paper.evaluate((element) => element.scrollTop)).toBe(360);
  await page.getByRole("button", { name: "Enter focus mode" }).click();
  await expect(page.getByRole("button", { name: "Exit focus mode" })).toBeVisible();
  await expect.poll(() => paper.evaluate((element) => element.scrollTop)).toBe(360);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await screenshot(page, testInfo, "wallpaper-mobile-focused.png");
  await page.getByRole("button", { name: "Exit focus mode" }).click();
  const scrollPosition = await paper.evaluate((element) => element.scrollTop);
  await appearance.click();
  for (const name of ["pressed-ferns", "monsoon-hills", "rain-on-the-window", "quiet-library"]) {
    await source.selectOption(name);
    await expect(paper).toHaveCSS("background-image", new RegExp(`${name}\\.webp`));
    expect((await page.request.get(`/wallpapers/${name}.webp`)).ok()).toBe(true);
    await screenshot(page, testInfo, `mobile-${name}.png`);
  }
  await source.press("Escape");
  await expect(picker).not.toBeVisible();
  await expectPrivateWallpaper(paper);
  await expect(body).toBeFocused();
  await expect.poll(() => paper.evaluate((element) => element.scrollTop)).toBe(scrollPosition);
  await appearance.click();
  await source.selectOption("monsoon-hills");
  await picker.getByRole("combobox", { name: "Paper texture" }).selectOption("linen");
  await picker.getByRole("button", { name: "Apply" }).click();
  await expect(picker).not.toBeVisible();
  await page.reload();
  await expect(paper).toHaveCSS("background-image", /monsoon-hills\.webp/);
  await expect(paper).toHaveAttribute("data-paper-texture", "linen");
  await appearance.click();
  await source.selectOption("custom");
  await picker.getByRole("button", { name: "Apply" }).click();
  await expect(picker).not.toBeVisible();
  await expectPrivateWallpaper(paper);
  await page.goto("/settings");
  await expectPrivateWallpaper(preview);
  const settings = page.getByRole("region", { name: "Notebook appearance" });
  expect(await settings.evaluate((element) => {
    const gallery = element.querySelector(".appearance-gallery")!;
    return gallery.getBoundingClientRect().right <= element.getBoundingClientRect().right;
  })).toBe(true);

  await remove.click();
  await expect(preview).toHaveCSS("background-image", "none");
  await expect(page.getByRole("status").filter({ hasText: "Save settings to remove your wallpaper." })).toBeVisible();
  const discard = page.getByRole("button", { name: "Discard changes" });
  await screenshot(page, testInfo, "wallpaper-removal-preview.png");
  await discard.click();
  await expectPrivateWallpaper(preview);
  await expect(save).toBeDisabled();
  await expect(discard).toBeDisabled();
  await remove.click();
  await save.click();
  await expect(page.getByRole("status").filter({ hasText: "Wallpaper settings saved." })).toBeVisible();
  await page.reload();
  await expect(preview).toHaveCSS("background-image", "none");
  expect((await page.request.get(downloadPath)).status()).toBe(404);
  const oldDownload = await page.request.get(download.url()).catch(() => {
    throw new Error("Could not check the expired wallpaper download.");
  });
  expect(oldDownload.ok()).toBe(false);
});
