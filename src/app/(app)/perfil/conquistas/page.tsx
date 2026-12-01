import { loadProfileOverview } from "@/lib/profileOverview";
import { AchievementTracks } from "@/components/AchievementTracks";
import { UnlockCelebration } from "@/components/UnlockCelebration";
import { payAchievementCoins } from "@/lib/coinAchievements";

export default async function PerfilConquistasPage() {
  const data = await loadProfileOverview();
  payAchievementCoins(data.profile, data.tracks);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-black text-white">Conquistas</h1>
      <AchievementTracks tracks={data.tracks} classics={data.classics()} />
      <UnlockCelebration unlocks={data.newUnlocks} />
    </div>
  );
}
