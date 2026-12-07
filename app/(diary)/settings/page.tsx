import { DiaryWorkspace } from "@/components/diary/diary-workspace";
import { loadDiary } from "@/lib/diary-data";

export default async function SettingsPage() {
  const list = await loadDiary({});
  return <DiaryWorkspace {...list} settings />;
}
