import { PageHeader } from "@/components/PageHeader";
import { Trophy } from "lucide-react";
import { loadProfileOverview } from "@/lib/profileOverview";
import { AchievementTracks } from "@/components/AchievementTracks";
import { UnlockCelebration } from "@/components/UnlockCelebration";
import { payAchievementCoins } from "@/lib/coinAchievements";

export default async function PerfilConquistasPage() {
  const data = await loadProfileOverview();
  payAchievementCoins(data.profile, data.tracks);

  return (
    <div className="mx-auto max-w-2xl space-y-4 pc:max-w-5xl">
      <PageHeader eyebrow="Meu perfil" title="Conquistas" description="Metas para subir de nível e ganhar moedas." icon={<Trophy className="h-5 w-5" />} backHref="/perfil" backLabel="Voltar para Meu perfil" />
      <AchievementTracks tracks={data.tracks} classics={data.classics()} />
      <UnlockCelebration unlocks={data.newUnlocks} />
    </div>
  );
}
