import { z } from "zod";

export const wallpaperBucket = "diary-backgrounds";
const wallpaperLimit = 2_000_000;

export function isWallpaperSizeAllowed(size: number) {
  return size > 0 && size < wallpaperLimit;
}
export const positions = ["center", "top", "bottom"] as const;
export const fits = ["cover", "contain"] as const;
export const builtInWallpapers = {
  "rose-garden": { label: "Rose garden", url: "/wallpapers/rose-garden.webp" },
  "golden-hour": { label: "Golden hour", url: "/wallpapers/golden-hour.webp" },
  "pressed-ferns": { label: "Pressed ferns", url: "/wallpapers/pressed-ferns.webp" },
  "monsoon-hills": { label: "Monsoon hills", url: "/wallpapers/monsoon-hills.webp" },
  "rain-on-the-window": { label: "Rain on the window", url: "/wallpapers/rain-on-the-window.webp" },
  "quiet-library": { label: "Quiet library", url: "/wallpapers/quiet-library.webp" },
} as const;
type WallpaperPreset = keyof typeof builtInWallpapers;
export const wallpaperSources = ["none", "custom", ...Object.keys(builtInWallpapers) as WallpaperPreset[]] as const;
export const paperTextures = ["ruled", "plain", "dotted", "linen"] as const;
export const textureLabels = { ruled: "Ruled", plain: "Plain", dotted: "Dotted", linen: "Linen" };
export const wallpaperOptions = z.object({
  overlay: z.number().int().min(0).max(100),
  position: z.enum(positions),
  fit: z.enum(fits),
  source: z.enum(wallpaperSources),
  texture: z.enum(paperTextures),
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

export function wallpaperUrl({ source, url }: Wallpaper) {
  if (source === "none") return null;
  return source === "custom" ? url : builtInWallpapers[source].url;
}

export function wallpaperStyle(wallpaper: Wallpaper) {
  const url = wallpaperUrl(wallpaper);
  if (!url) return {};
  const { fit, overlay, position } = wallpaper;
  return {
    backgroundImage: `linear-gradient(rgb(255 248 238 / ${overlay}%), rgb(255 248 238 / ${overlay}%)), url(${JSON.stringify(url)})`,
    backgroundSize: `100% 100%, ${fit}`,
    backgroundPosition: `center, ${position}`,
    backgroundRepeat: "no-repeat",
  };
}
