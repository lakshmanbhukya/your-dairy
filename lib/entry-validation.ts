import { getSchema } from "@tiptap/core";
import { z } from "zod";
import { diaryExtensions, textAlignments } from "@/components/diary/editor-extensions";
import type { Json } from "@/lib/database.types";
import { validLink } from "./entry-fields";

export { diaryDate, entryId, literalSearch, localDiaryDate, validLink } from "./entry-fields";

export const emptyDocument = { type: "doc", content: [{ type: "paragraph" }] };
const editorSchema = getSchema(diaryExtensions);
const textAlignment = z.enum(textAlignments);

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
