import { Feather } from "lucide-react";

export default function LoadingDiary() {
  return (
    <main className="diary-empty" role="status" aria-busy="true">
      <Feather className="diary-loading-icon" size={28} strokeWidth={1.75} aria-hidden="true" />
      <span>Loading your diary…</span>
    </main>
  );
}
