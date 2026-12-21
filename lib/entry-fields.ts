import { z } from "zod";

export const entryId = z.uuid();
export const diaryDate = z.iso.date();

export function validLink(href: unknown) {
  if (typeof href !== "string") return false;
  try {
    return ["http:", "https:", "mailto:"].includes(new URL(href).protocol);
  } catch {
    return false;
  }
}

export function localDiaryDate(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
export function literalSearch(value: string) {
  // PostgreSQL's ***= director treats the remainder of the pattern literally.
  return JSON.stringify(`***=${value}`);
}
