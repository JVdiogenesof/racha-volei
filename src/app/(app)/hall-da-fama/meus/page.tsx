import { MyHallView } from "@/components/Hall";
import { loadHallPage } from "../loadHallPage";

export default async function MyHallPage() {
  const { hall, profile } = await loadHallPage();
  return <MyHallView hall={hall} me={profile.id} />;
}
