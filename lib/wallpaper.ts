import { z } from "zod";

export const wallpaperBucket = "diary-backgrounds";
const wallpaperLimit = 2_000_000;

export function isWallpaperSizeAllowed(size: number) {
  return size > 0 && size < wallpaperLimit;
}
export const positions = ["center", "top", "bottom"] as const;
export const fits = ["cover", "contain"] as const;
export const wallpaperOptions = z.object({
  overlay: z.number().int().min(0).max(100),
  position: z.enum(positions),
  fit: z.enum(fits),
});
export type WallpaperOptions = z.infer<typeof wallpaperOptions>;
export type Wallpaper = WallpaperOptions & { url: string | null; hasImage: boolean };
export const wallpaperMime = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;
export type WallpaperExtension = keyof typeof wallpaperMime;

export function wallpaperExtension(type: string, header: Uint8Array) {
  if (type === "image/jpeg" && header[0] === 255 && header[1] === 216 && header[2] === 255) return "jpg";
  if (type === "image/png" && [137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => header[i] === byte)) return "png";
  if (type === "image/webp" && String.fromCharCode(...header.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...header.slice(8, 12)) === "WEBP") return "webp";
  return null;
}

export function wallpaperStyle({ url, fit, overlay, position }: Wallpaper) {
  if (!url) return {};
  return {
    backgroundImage: `linear-gradient(rgb(250 249 248 / ${overlay}%), rgb(250 249 248 / ${overlay}%)), url(${JSON.stringify(url)})`,
    backgroundSize: `100% 100%, ${fit}`,
    backgroundPosition: `center, ${position}`,
    backgroundRepeat: "no-repeat",
  };
}
