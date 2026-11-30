-- Racha especial: o 1º e o 2º time ganham o bônus de ranking (mesmo percentual
-- do bônus das moedas) do fim do racha até o próximo racha do ranking.
-- Aditiva: só cria uma coluna (desligada por padrão) e duas funções.

alter table public.events
  add column if not exists special_rank_bonus boolean not null default false;

-- Quem ficou em 1º e 2º num racha especial. Calculado na hora, a partir dos
-- jogos registrados: corrigir ou desfazer um placar já muda o resultado.
--
-- Com final jogada: campeão e vice. Sem final: quem venceu mais; empate por
-- saldo de pontos e depois por pontos feitos (empate total divide a posição).
-- Time sem nenhuma vitória não ganha. Só recebe quem estava no time nos jogos
-- e continua confirmado no racha.
create or replace function public.special_racha_winners(p_event_id uuid)
returns table (profile_id uuid, place integer)
language sql
stable
security definer
set search_path = public
as $$
  with event as (
    select e.id from public.events e
    where e.id = p_event_id and e.special_rank_bonus and e.counts_for_ranking and e.status = 'finished'
  ),
  games as (
    select w.team_id as winner_id, w.loser_team_id as loser_id, w.winning_profile_ids, w.losing_profile_ids,
           coalesce(w.winner_score, greatest(m.score_a, m.score_b), 0) as winner_points,
           coalesce(w.loser_score, least(m.score_a, m.score_b), 0) as loser_points
    from event
    join public.match_wins w on w.event_id = event.id
    left join public.tournament_matches m on m.id = w.match_id
    where w.loser_team_id is not null
  ),
  sides as (
    select winner_id as team_id, 1 as win, winner_points - loser_points as balance, winner_points as points, winning_profile_ids as players from games
    union all
    select loser_id, 0, loser_points - winner_points, loser_points, losing_profile_ids from games
  ),
  final_match as (
    select case when m.score_a > m.score_b then m.team_a_id else m.team_b_id end as champion_id,
           case when m.score_a > m.score_b then m.team_b_id else m.team_a_id end as runner_up_id
    from event
    join public.tournament_matches m on m.event_id = event.id
    where m.stage = 'final' and m.score_a is not null and m.score_b is not null and m.score_a <> m.score_b
    limit 1
  ),
  placed as (
    select champion_id as team_id, 1 as place from final_match
    union all
    select runner_up_id, 2 from final_match
    union all
    select ranked.team_id, ranked.place
    from (
      select s.team_id, (rank() over (order by sum(s.win) desc, sum(s.balance) desc, sum(s.points) desc))::integer as place, sum(s.win) as wins
      from sides s
      group by s.team_id
    ) ranked
    where not exists (select 1 from final_match) and ranked.place <= 2 and ranked.wins > 0
  )
  select player.id, min(placed.place)::integer
  from placed
  join sides on sides.team_id = placed.team_id
  cross join lateral unnest(sides.players) as player(id)
  join public.attendance a on a.event_id = p_event_id and a.profile_id = player.id and a.status = 'confirmed'
  group by player.id
$$;

revoke all on function public.special_racha_winners(uuid) from public, anon;
grant execute on function public.special_racha_winners(uuid) to authenticated, service_role;

-- Bônus valendo agora: moedas OU racha especial. Nunca somam (um por pessoa).
create or replace function public.active_rank_boosts()
returns table (profile_id uuid, percent integer)
language sql
stable
security definer
set search_path = public
as $$
  with latest as (
    select e.id from public.events e
    where e.community = 'court' and e.counts_for_ranking and e.status = 'finished'
    order by e.date desc, e.time desc
    limit 1
  ),
  boosted as (
    select c.profile_id from public.coin_entries c join latest on latest.id = c.event_id
    where c.kind = 'rank_boost' and c.voided_at is null
    union
    select w.profile_id from latest cross join lateral public.special_racha_winners(latest.id) w
  )
  select boosted.profile_id, s.boost_percent from boosted cross join public.coin_settings s
$$;
