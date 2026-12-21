import type { JSONContent } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";

export interface Draft { title: string; content: JSONContent | Node }
export const pendingDrafts = new Map<string, { draft: Draft; revision: number }>();
export const hasPendingDrafts = () => pendingDrafts.size > 0;
