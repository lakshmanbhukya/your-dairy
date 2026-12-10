import { DiaryWorkspace } from "@/components/diary/diary-workspace";
import { loadDiary, type DiarySearch } from "@/lib/diary-data";

export default async function EntriesPage({ searchParams }: { searchParams: Promise<DiarySearch> }) {
  const list = await loadDiary(await searchParams, { home: true });
  return <DiaryWorkspace {...list} />;
}
