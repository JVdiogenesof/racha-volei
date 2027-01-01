import { HallHome } from "@/components/Hall";
import { loadHallPage } from "./loadHallPage";

export default async function HallPage() {
  const { hall, profile } = await loadHallPage();
  return <HallHome hall={hall} me={profile.id} />;
}
