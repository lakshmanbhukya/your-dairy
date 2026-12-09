import type { ReactNode } from "react";
import { TrashUndoProvider } from "@/components/diary/trash-undo";

export default function DiaryLayout({ children }: { children: ReactNode }) {
  return <TrashUndoProvider>{children}</TrashUndoProvider>;
}
