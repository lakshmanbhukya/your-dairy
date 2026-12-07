import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const setup = process.env.DIARY_E2E_SETUP === "1";
const live = Boolean(process.env.SUPABASE_TEST_URL);
const email = live ? process.env.SUPABASE_TEST_EMAIL! : "owner@example.test";
const password = live ? process.env.SUPABASE_TEST_PASSWORD! : "local-test-password";

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/entries$/);
}

test("explains setup when Supabase is unconfigured", async ({ page }) => {
  test.skip(!setup, "Run with DIARY_E2E_SETUP=1 to test missing configuration.");
  await page.goto("/entries");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Sign in to your diary" })).toBeVisible();
  await expect(page.getByText(".env.local", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in" })).toHaveCount(0);
});

test("writes and exports a diary entry and switches workspace layouts", async ({ page }) => {
  test.skip(setup, "Needs the loopback Supabase fixture.");
  const testTitle = `A fictional diary entry ${randomUUID().slice(0, 8)}`;
  await page.goto("/entries");
  await expect(page).toHaveURL(/\/login$/);
  expect((await page.request.get("/api/export")).status()).toBe(401);
  await signIn(page);

  const navigation = page.getByRole("complementary", { name: "Diary navigation" });
  const entryList = page.getByRole("complementary", { name: "Entry list" });
  await navigation.getByRole("button", { name: "New entry" }).click();
  await expect(page).toHaveURL(/\/entries\/[\da-f-]+$/);
  const title = page.getByRole("textbox", { name: "Entry title" });
  const body = page.getByLabel("Diary content");
  await title.fill(testTitle);
  await body.fill("The diary saved these words.");
  await expect(page.getByRole("article", { name: "Writing workspace" }).getByRole("status"))
    .toHaveText("All changes saved");
  await page.reload();
  await expect(title).toHaveValue(testTitle);
  await expect(body).toHaveText("The diary saved these words.");

  const search = entryList.getByRole("searchbox", { name: "Search entries" });
  await search.fill("fictional");
  await expect(page).toHaveURL(/\/entries\/[\da-f-]+\?q=fictional$/);
  await expect(search).toBeFocused();
  await expect(title).toHaveValue(testTitle);

  await page.keyboard.press("Control+Shift+F");
  await expect(navigation).toBeHidden();
  await expect(entryList).toBeHidden();
  await expect(page.getByRole("button", { name: "Exit focus mode" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(navigation).toBeVisible();
  await expect(entryList).toBeVisible();
  await expect(body).toHaveText("The diary saved these words.");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Entries", exact: true }).click();
  const drawer = page.getByRole("dialog", { name: "Diary and entries" });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("link", { name: new RegExp(testTitle) })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  const exported = await page.request.get("/api/export");
  expect(exported.ok()).toBe(true);
  expect(exported.headers()["content-disposition"]).toContain("my-diary.json");
  expect(await exported.json()).toMatchObject({
    version: 1, entries: expect.arrayContaining([expect.objectContaining({ title: testTitle })]),
  });
});

test("uploads, downloads, and removes a private wallpaper", async ({ page }) => {
  test.skip(setup || !live, "Needs an isolated local Supabase account and private Storage.");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4////fwAJ+wP9KobjigAAAABJRU5ErkJggg==", "base64");
  const downloadPath = "/api/wallpaper";
  expect((await page.request.get(downloadPath)).status()).toBe(401);
  await signIn(page);
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  expect((await page.request.get(downloadPath)).status()).toBe(404);

  const preview = page.getByText("A quiet place to write.", { exact: true });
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
  await expect(preview).toHaveCSS("background-image", /diary-backgrounds/);
  await expect(fit).toHaveValue("contain");
  await expect(position).toHaveValue("bottom");
  await expect(page.getByRole("link", { name: "Download wallpaper" })).toHaveAttribute("href", downloadPath);

  const download = await page.request.get(downloadPath);
  expect(download.ok()).toBe(true);
  expect(download.headers()["content-disposition"]).toContain("wallpaper.png");
  expect(await download.body()).toEqual(png);

  await remove.click();
  await expect(preview).toHaveCSS("background-image", "none");
  await page.getByRole("button", { name: "Reset preview" }).click();
  await expect(preview).toHaveCSS("background-image", /diary-backgrounds/);
  await remove.click();
  await save.click();
  await expect(page.getByRole("status").filter({ hasText: "Wallpaper settings saved." })).toBeVisible();
  await page.reload();
  await expect(preview).toHaveCSS("background-image", "none");
  expect((await page.request.get(downloadPath)).status()).toBe(404);
  expect((await page.request.get(download.url())).ok()).toBe(false);
});
