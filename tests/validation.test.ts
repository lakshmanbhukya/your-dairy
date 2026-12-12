import { expect, it } from "vitest";
import { emptyDocument, literalSearch, localDiaryDate, parseDocument } from "@/lib/entry-validation";
import { isWallpaperSizeAllowed, wallpaperExtension, wallpaperOptions } from "@/lib/wallpaper";

it("validates the editor document and extracts only its plain text", () => {
  expect(parseDocument(emptyDocument).text).toBe("");
  const content = { type: "doc", content: [
    { type: "paragraph", content: [{ type: "text", text: "First line" }] },
    { type: "paragraph", content: [{ type: "text", text: "Second line" }] },
  ] };
  expect(parseDocument(content).text).toBe("First line\nSecond line");
  expect(() => parseDocument({ type: "image" })).toThrow();
  const linked = structuredClone(content);
  Object.assign(linked.content[0].content[0], { marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] });
  expect(() => parseDocument(linked)).toThrow("Invalid link");

  const aligned = structuredClone(content);
  Object.assign(aligned.content[0], { attrs: { textAlign: "justify" } });
  expect(parseDocument(aligned)).toMatchObject({
    content: { content: [{ attrs: { textAlign: "justify" } }, { attrs: { textAlign: "left" } }] },
    text: "First line\nSecond line",
  });
  Object.assign(aligned.content[0], { attrs: { textAlign: "invalid" } });
  expect(() => parseDocument(aligned)).toThrow("Invalid text alignment");
});

it("uses the local diary date and escapes literal search operators", () => {
  expect(localDiaryDate(new Date(2026, 0, 2, 23, 55))).toBe("2026-01-02");
  expect(JSON.parse(literalSearch('50%_off*,"now"'))).toBe('***=50%_off*,"now"');
});

it("matches wallpaper bytes to declared type and constrains preferences", () => {
  const png = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);
  expect(wallpaperExtension("image/png", png)).toBe("png");
  expect(wallpaperExtension("image/jpeg", png)).toBeNull();
  const appearance = { overlay: 80, position: "top", fit: "cover", source: "rose-garden", texture: "linen" };
  expect(wallpaperOptions.safeParse(appearance).success).toBe(true);
  expect(wallpaperOptions.safeParse({ ...appearance, overlay: 101 }).success).toBe(false);
  expect(wallpaperOptions.safeParse({ ...appearance, source: "/unlisted-image" }).success).toBe(false);
  expect(wallpaperOptions.safeParse({ ...appearance, texture: "unknown" }).success).toBe(false);
});

it("accepts nonempty wallpapers strictly below 2 MB", () => {
  expect(isWallpaperSizeAllowed(0)).toBe(false);
  expect(isWallpaperSizeAllowed(1_999_999)).toBe(true);
  expect(isWallpaperSizeAllowed(2_000_000)).toBe(false);
  expect(isWallpaperSizeAllowed(2_000_001)).toBe(false);
});
