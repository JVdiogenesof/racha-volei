import { PageHeader } from "@/components/PageHeader";
import { notFound, redirect } from "next/navigation";
import { Trophy, X } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { Avatar } from "@/components/Avatar";
import { ActionForm } from "@/components/ActionForm";
import { ShareMvpArtButton } from "@/components/ShareMvpArtButton";
import { setMvp, clearMvp } from "./actions";
import { getActiveCommunity } from "@/lib/community";
import { getEventPlayers, type EventPlayer as Candidato } from "@/lib/eventPlayers";
import { dayHourLabel, getMvpPoll } from "@/lib/rachaPlay";

export default async function MvpPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await requireProfile();
  // Só os organizadores escolhem o destaque; o resto da galera vê na tela "Como foi o racha".
  if (!profile.is_organizer) redirect(`/racha/${id}/resumo`);
  const supabase = await createClient();
  const community = await getActiveCommunity();

  const [{ data: event }, candidatos, poll] = await Promise.all([
    supabase.from("events").select("id, date, status, mvp_profile_id, mvp_profile_id_2, community").eq("id", id).maybeSingle(),
    getEventPlayers(supabase, id),
    getMvpPoll(supabase, id),
  ]);
  if (!event) notFound();
  if (event.community !== community) notFound();

  const eventFinished = event.status === "finished";

  const candidatoById = new Map(candidatos.map((c) => [c.profileId, c]));
  const destaques = [event.mvp_profile_id, event.mvp_profile_id_2]
    .map((pid) => (pid ? candidatoById.get(pid) ?? null : null))
    .filter((c): c is Candidato => c !== null);

  const slots: { slot: "1" | "2"; profileId: string | null }[] = [
    { slot: "1", profileId: event.mvp_profile_id },
    { slot: "2", profileId: event.mvp_profile_id_2 },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={new Date(`${event.date}T00:00:00`).toLocaleDateString("pt-BR")}
        title="Jogadores Destaque"
        description={!eventFinished ? "Libera depois que o organizador terminar o evento." : profile.is_organizer ? "Escolha até dois melhores jogadores desse racha." : "Os Jogadores Destaque são escolhidos pelos organizadores depois do racha."}
        icon={<Trophy className="h-5 w-5" />}
        backHref={`/racha/${id}/confirmar`}
        backLabel="Voltar para o racha"
      />

      {!eventFinished ? (
        <p className="rounded-xl border border-white/10 bg-white/5 px-4 py-6 text-center text-sm text-white/60">
          Ainda não dá pra escolher os Jogadores Destaque — o racha precisa ser finalizado primeiro.
        </p>
      ) : !profile.is_organizer ? (
        <div className="rounded-xl border border-white/10 px-4 py-8 text-center">
          {destaques.length ? (
            <div className="flex flex-wrap items-center justify-center gap-8">
              {destaques.map((d) => (
                <div key={d.profileId}>
                  <Avatar src={d.avatarUrl} name={d.fullName} size="md" />
                  <p className="mt-3 text-lg font-semibold text-white">🏆 {d.fullName}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-white/60">Os organizadores ainda não escolheram os Jogadores Destaque.</p>
          )}
          {destaques.length > 0 && (
            <p className="mt-3 text-sm text-white/60">
              {destaques.length > 1 ? "foram os Jogadores Destaque" : "foi o Jogador Destaque"} desse racha!
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {poll && (
            <section className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
              <h2 className="text-sm font-black text-white">Votação da galera</h2>
              <p className="mt-1 text-xs leading-relaxed text-white/70">
                {poll.voters} {poll.voters === 1 ? "pessoa votou" : "pessoas votaram"}.{" "}
                {poll.open
                  ? `Vai até ${dayHourLabel(poll.closes_at)}, e os 2 mais votados viram Destaque sozinhos. Se você escolher alguém abaixo, vale a sua escolha e a votação para.`
                  : poll.outcome === "tie"
                    ? "Terminou empatada: escolha entre os mais votados."
                    : poll.outcome === "few_votes"
                      ? "Teve menos de 5 votantes, então a escolha é da organização."
                      : poll.outcome === "decided"
                        ? "O resultado já foi aplicado."
                        : "Vale a escolha da organização."}
              </p>
              {Boolean(poll.tally?.length) && (
                <ol className="mt-2 space-y-1">
                  {poll.tally!.slice(0, 6).map((row) => (
                    <li key={row.profile_id} className="flex justify-between gap-3 text-sm text-white">
                      <span className="min-w-0 truncate">{candidatoById.get(row.profile_id)?.fullName ?? "Jogador"}</span>
                      <b className="shrink-0 tabular-nums">{row.votes} {row.votes === 1 ? "voto" : "votos"}</b>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          )}
          {slots.map(({ slot, profileId }) => {
            const chosen = profileId ? candidatoById.get(profileId) ?? null : null;
            const otherProfileId = slot === "1" ? event.mvp_profile_id_2 : event.mvp_profile_id;
            return (
              <section key={slot}>
                <h2 className="mb-2 text-sm font-semibold text-white/70">Jogador Destaque {slot}</h2>
                {chosen ? (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar src={chosen.avatarUrl} name={chosen.fullName} size="sm" />
                      <span className="truncate text-sm text-white">🏆 {chosen.fullName}</span>
                    </div>
                    <ActionForm action={clearMvp} successMessage="Escolha removida.">
                      <input type="hidden" name="eventId" value={id} />
                      <input type="hidden" name="slot" value={slot} />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-white/70 hover:bg-white/5"
                      >
                        <X className="h-3.5 w-3.5" strokeWidth={2} />
                        Remover escolha
                      </button>
                    </ActionForm>
                  </div>
                ) : (
                  <ul className="divide-y divide-white/10 rounded-xl border border-white/10">
                    {candidatos
                      .filter((c) => c.profileId !== otherProfileId)
                      .map((c) => (
                        <li key={c.profileId} className="flex items-center justify-between gap-3 px-4 py-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <Avatar src={c.avatarUrl} name={c.fullName} size="sm" />
                            <span className="truncate text-sm text-white">{c.fullName}</span>
                          </div>
                          <ActionForm action={setMvp} successMessage={`${c.fullName} escolhido(a) como Jogador Destaque!`}>
                            <input type="hidden" name="eventId" value={id} />
                            <input type="hidden" name="profileId" value={c.profileId} />
                            <input type="hidden" name="slot" value={slot} />
                            <button
                              type="submit"
                              className="whitespace-nowrap rounded-lg bg-brand-purple px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-purple-dark"
                            >
                              Escolher
                            </button>
                          </ActionForm>
                        </li>
                      ))}
                    {!candidatos.filter((c) => c.profileId !== otherProfileId).length && (
                      <li className="px-4 py-6 text-center text-sm text-white/60">Ninguém disponível pra escolher.</li>
                    )}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}

      {eventFinished && destaques.length > 0 && (
        <section className="rounded-2xl border border-purple-300/20 bg-purple-400/[0.08] p-4">
          <p className="mb-3 text-sm text-white/65">
            Gere uma arte vertical dos destaques para publicar no Instagram ou enviar no WhatsApp.
          </p>
          <ShareMvpArtButton eventId={id} eventDate={event.date} />
        </section>
      )}
    </div>
  );
}
