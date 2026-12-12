import { getSchema } from "@tiptap/core";
import { z } from "zod";
import { diaryExtensions, textAlignments } from "@/components/diary/editor-extensions";
import type { Json } from "@/lib/database.types";

export const entryId = z.uuid();
export const diaryDate = z.iso.date();
export const emptyDocument = { type: "doc", content: [{ type: "paragraph" }] };
const editorSchema = getSchema(diaryExtensions);
const textAlignment = z.enum(textAlignments);

export function validLink(href: unknown) {
  if (typeof href !== "string") return false;
  try {
    return ["http:", "https:", "mailto:"].includes(new URL(href).protocol);
  } catch {
    return false;
  }
}

export function parseDocument(input: unknown): { content: Json; text: string } {
  const serialized = JSON.stringify(input);
  if (!serialized || serialized.length > 300_000) throw new Error("Invalid document size.");
  const document = editorSchema.nodeFromJSON(input);
  if (document.type !== editorSchema.topNodeType) throw new Error("Invalid document.");
  document.check();
  document.descendants((node) => {
    if ("textAlign" in node.attrs && !textAlignment.safeParse(node.attrs.textAlign).success) {
      throw new Error("Invalid text alignment.");
    }
    for (const mark of node.marks) {
      if (mark.type.name === "link" && !validLink(mark.attrs.href)) throw new Error("Invalid link.");
    }
  });
  return {
    content: document.toJSON() as Json,
    text: document.textBetween(0, document.content.size, "\n").trim(),
  };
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
