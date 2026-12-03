import { createClient } from "@/lib/supabase/server";
import { teamIconFor } from "@/lib/teamLogos";
import { imageUrlToDataUrl } from "@/lib/serverImageData";
import { loadArtAssets, loadArtFonts } from "@/lib/art/kit";
import { renderConfrontationsArt, type ConfrontationArt } from "@/lib/art/racha";
import { generateRoundRobinPairs, roundRobinPairKey } from "@/lib/torneioStandings";

export const dynamic = "force-dynamic";

type Confrontation = ConfrontationArt;

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Não autorizado", { status: 401 });

  const [{ data: event, error: eventError }, { data: generation, error: generationError }] = await Promise.all([
    supabase.from("events").select("date, time, location, is_pre_torneio, is_mini_torneio").eq("id", id).maybeSingle(),
    supabase.from("team_generations").select("id").eq("event_id", id).order("generated_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (eventError || generationError) return new Response("Não foi possível carregar os confrontos", { status: 500 });
  if (!event) return new Response("Racha não encontrado", { status: 404 });
  if (!generation) return new Response("Os times ainda não foram gerados", { status: 409 });

  const { data: teamRows, error: teamError } = await supabase.from("teams").select("id, team_number, name").eq("generation_id", generation.id).order("team_number");
  if (teamError) return new Response("Não foi possível carregar os times", { status: 500 });
  const teamLabelById = new Map((teamRows ?? []).map((team) => [team.id, team.name || `Time ${team.team_number}`]));
  if (!teamLabelById.size) return new Response("Nenhum time encontrado", { status: 409 });

  let confrontations: Confrontation[] = [];
  if (event.is_pre_torneio || event.is_mini_torneio) {
    const { data: matchRows, error } = await supabase
      .from("tournament_matches")
      .select("id, stage, team_a_id, team_b_id, score_a, score_b")
      .eq("event_id", id);
    if (error) return new Response("Não foi possível carregar a tabela de jogos", { status: 500 });
    const stageOrder = { group: 0, third_place: 1, final: 2 } as const;
    const groupOrder = new Map(
      generateRoundRobinPairs((teamRows ?? []).map((team) => team.id))
        .map(([teamAId, teamBId], index) => [roundRobinPairKey(teamAId, teamBId), index]),
    );
    confrontations = (matchRows ?? [])
      .sort((first, second) => {
        const stageDifference = stageOrder[first.stage as keyof typeof stageOrder] - stageOrder[second.stage as keyof typeof stageOrder];
        if (stageDifference !== 0) return stageDifference;
        if (first.stage !== "group" || second.stage !== "group") return 0;
        return (groupOrder.get(roundRobinPairKey(first.team_a_id, first.team_b_id)) ?? Number.MAX_SAFE_INTEGER)
          - (groupOrder.get(roundRobinPairKey(second.team_a_id, second.team_b_id)) ?? Number.MAX_SAFE_INTEGER);
      })
      .map((match) => ({
        id: match.id,
        stage: match.stage,
        teamA: teamLabelById.get(match.team_a_id) ?? "Time A",
        teamB: teamLabelById.get(match.team_b_id) ?? "Time B",
        scoreA: match.score_a,
        scoreB: match.score_b,
      }));
  } else {
    const { data: winRows, error } = await supabase
      .from("match_wins")
      .select("id, team_id, loser_team_id, recorded_at, winner_score, loser_score")
      .eq("event_id", id)
      .not("loser_team_id", "is", null)
      .order("recorded_at");
    if (error) return new Response("Não foi possível carregar os confrontos", { status: 500 });
    confrontations = (winRows ?? []).flatMap((match) => match.loser_team_id ? [{
      id: match.id,
      stage: "normal" as const,
      teamA: teamLabelById.get(match.team_id) ?? "Time vencedor",
      teamB: teamLabelById.get(match.loser_team_id) ?? "Time adversário",
      // O vencedor fica à esquerda; jogos lançados sem placar continuam com "VS".
      scoreA: match.winner_score,
      scoreB: match.loser_score,
    }] : []);
  }

  if (!confrontations.length) return new Response("Ainda não há confrontos para gerar a arte.", { status: 409 });
  // Ícones dos times como data URL (o gerador não busca imagens locais sozinho).
  const names = [...new Set(confrontations.flatMap((match) => [match.teamA, match.teamB]))];
  const icons: Record<string, string> = {};
  await Promise.all(names.map(async (name) => {
    const path = teamIconFor(name);
    const data = path ? await imageUrlToDataUrl(new URL(path, request.url).toString()) : null;
    if (data) icons[name] = data;
  }));
  const [assets, fonts] = await Promise.all([loadArtAssets(request.url), loadArtFonts(request.url)]);
  return renderConfrontationsArt({
    data: {
      date: event.date,
      time: event.time,
      location: event.location,
      isPreTournament: event.is_pre_torneio,
      isMiniTournament: event.is_mini_torneio,
      confrontations,
      icons,
    },
    assets,
    fonts,
    filename: `confrontos-racha-${event.date}.png`,
  });
}
