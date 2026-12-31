import { redirect } from "next/navigation";
import { Bell, ChevronDown, IdCard, Medal, Palette, SlidersHorizontal, Sparkles, Star } from "lucide-react";
import { canSeePlayerNotes } from "@/lib/noteVisibility";
import { getPlayerRatings, getRatingWeights } from "@/lib/ratings";
import { formatPointsDiff, ROLLING_INDEX_EVENT_COUNT } from "@/lib/seasonRanking";
import { SKILL_CATEGORIES, SKILL_LABELS, finalScoresForPlayer, overallScore } from "@/lib/scoring";
import { getPlayerRankingPositions } from "@/lib/playerCard";
import { loadProfileOverview } from "@/lib/profileOverview";
import { COIN_PATH, getCoinBalance } from "@/lib/coins";
import { canSeeStore } from "@/lib/store";
import { payAchievementCoins } from "@/lib/coinAchievements";
import { ScoreBar } from "@/components/ScoreBar";
import { SharePlayerCard } from "@/components/SharePlayerCard";
import { UnlockCelebration } from "@/components/UnlockCelebration";
import { ProfileMenu, type ProfileMenuItem } from "@/components/ProfileMenu";

/** Endereços antigos das abas (ex.: /perfil?aba=personalizar). */
const OLD_TABS: Record<string, string> = { personalizar: "/perfil/visual", medalhas: "/perfil/medalhas", conquistas: "/perfil/conquistas" };

export default async function PerfilPage({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const { aba } = await searchParams;
  if (aba && Object.hasOwn(OLD_TABS, aba)) redirect(OLD_TABS[aba]);

  const data = await loadProfileOverview();
  const { profile, supabase, season, stats } = data;
  const approved = profile.status === "approved";
  payAchievementCoins(profile, data.tracks);
  const showNotes = canSeePlayerNotes(profile);
  const [coins, ratings] = await Promise.all([
    approved ? getCoinBalance(supabase, profile.id) : Promise.resolve(null),
    showNotes ? Promise.all([getPlayerRatings(supabase, profile.id), getRatingWeights(supabase)]) : Promise.resolve(null),
  ]);
  const finalScores = ratings ? finalScoresForPlayer(ratings[0].self, ratings[0].organizer, ratings[1].selfWeight, ratings[1].organizerWeight) : null;

  const matches = season ? season.totalWins + season.totalLosses : 0;
  // O desempenho recente e o saldo, que antes ficavam em quadros separados, vão dentro do cartão.
  const recordLine = season && matches > 0
    ? `Últimos ${ROLLING_INDEX_EVENT_COUNT} rachas: ${season.totalWins} ${season.totalWins === 1 ? "vitória" : "vitórias"}, ${season.totalLosses} ${season.totalLosses === 1 ? "derrota" : "derrotas"}${season.pointsFor + season.pointsAgainst > 0 ? `, saldo ${formatPointsDiff(season.pointsDiff)}` : ""}`
    : null;

  const featured = data.featuredBadges.length;
  const mine: ProfileMenuItem[] = [
    ...(approved
      ? [{
          href: COIN_PATH,
          // eslint-disable-next-line @next/next/no-img-element
          icon: <img src="/moeda-vpa-icone-v3.webp" alt="" width={26} height={26} />,
          title: canSeeStore(profile) ? "Loja VPA" : "Moedas VPA",
          detail: canSeeStore(profile) ? "Itens, vantagens e suas moedas" : "Saldo, recompensas e extrato",
          value: coins === null ? undefined : String(coins),
        }]
      : []),
    { href: "/perfil/visual", icon: <Palette className="h-4 w-4" />, title: "Meu visual", detail: "Foto, moldura, banner e efeito" },
    {
      href: "/perfil/medalhas",
      icon: <Medal className="h-4 w-4" />,
      title: "Medalhas",
      detail: data.earnedCount ? `${data.earnedCount} ${data.earnedCount === 1 ? "ganha" : "ganhas"} · ${featured} no cartão` : "Nenhuma ainda",
    },
    {
      href: "/perfil/conquistas",
      icon: <Sparkles className="h-4 w-4" />,
      title: "Conquistas",
      detail: `${data.unlockedLevelCount} ${data.unlockedLevelCount === 1 ? "nível liberado" : "níveis liberados"}`,
      badge: data.newUnlocks.length ? `${data.newUnlocks.length} ${data.newUnlocks.length === 1 ? "nova" : "novas"}` : undefined,
    },
  ];
  const account: ProfileMenuItem[] = approved
    ? [
        { href: "/perfil/dados", icon: <IdCard className="h-4 w-4" />, title: "Meus dados", detail: "Nome, telefone, aniversário e posição" },
        { href: "/perfil/autoavaliacao", icon: <SlidersHorizontal className="h-4 w-4" />, title: "Autoavaliação", detail: "Suas notas de jogo" },
        { href: "/perfil/notificacoes", icon: <Bell className="h-4 w-4" />, title: "Notificações", detail: "Avisos no celular" },
      ]
    : [];

  return (
    <div className="mx-auto max-w-2xl space-y-3 pc:grid pc:max-w-6xl pc:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] pc:items-start pc:gap-6 pc:space-y-0">
      <h1 className="sr-only">Meu perfil</h1>

      {/* No PC (visual 2027): cartão parado à esquerda, menus à direita. */}
      <div id="cartao-vpa" className="scroll-mt-24 pc:sticky pc:top-24">
        <SharePlayerCard
          fullName={profile.full_name}
          avatarUrl={profile.avatar_url}
          nickname={profile.nickname_badge}
          stats={{
            attendance: stats.attendance,
            wins: stats.wins,
            mvp: stats.mvp,
            performance: season && matches > 0 ? Math.round((season.totalWins / matches) * 100) : null,
          }}
          rankings={getPlayerRankingPositions(data.rankingCounts, data.seasonScores, profile.id, data.approvedIds)}
          recordLine={recordLine}
          avatarFrame={profile.avatar_frame}
          banner={data.extras.profile_banner}
          effect={data.extras.profile_effect}
          isSetter={profile.is_setter}
          featuredBadges={data.featuredBadges}
        />
      </div>

      <div className="min-w-0 space-y-3">
      <ProfileMenu title="Meu VPA" items={mine} />
      <ProfileMenu title="Minha conta" items={account} />

      {finalScores && (
        <details className="group rounded-2xl border border-white/10 bg-white/[0.035]">
          <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-3 py-2 [&::-webkit-details-marker]:hidden">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/8 text-purple-200"><Star className="h-4 w-4" /></span>
            <span className="min-w-0 flex-1 text-sm font-bold text-white">Nota final</span>
            <span className="text-sm font-black tabular-nums text-amber-200">{overallScore(finalScores).toFixed(1)}</span>
            <ChevronDown className="h-4 w-4 text-white/40 transition group-open:rotate-180" />
          </summary>
          <div className="space-y-3 border-t border-white/8 p-4">
            {SKILL_CATEGORIES.map((category) => (
              <ScoreBar key={category} label={SKILL_LABELS[category]} value={finalScores[category]} />
            ))}
          </div>
        </details>
      )}
      </div>

      <UnlockCelebration unlocks={data.newUnlocks} />
    </div>
  );
}
