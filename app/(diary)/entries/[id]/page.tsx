import { DiaryWorkspace } from "@/components/diary/diary-workspace";
import { loadDiary, type DiarySearch } from "@/lib/diary-data";

export default async function EntryPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<DiarySearch>;
}) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const diary = await loadDiary(search, { id });
  return <DiaryWorkspace {...diary} />;
}
