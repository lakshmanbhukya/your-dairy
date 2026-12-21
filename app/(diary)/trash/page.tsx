import { DiaryWorkspace } from "@/components/diary/diary-workspace";
import { loadDiary, loadTrash, type DiarySearch } from "@/lib/diary-data";

export default async function TrashPage({ searchParams }: { searchParams: Promise<DiarySearch> }) {
  const { page } = await searchParams;
  const [diary, trash] = await Promise.all([loadDiary({}, { includeWallpaper: false }), loadTrash(page)]);
  return <DiaryWorkspace {...diary} trash={trash} />;
}
