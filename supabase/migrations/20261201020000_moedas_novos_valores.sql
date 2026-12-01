-- Moedas VPA, valores pedidos em 01/12/2026:
--   jogar um racha +5, MVP +5, responder pesquisa +10,
--   1º na Liga VPA +10, 1º em racha especial +10, ganhar o pré-torneio +15.
-- Vale daqui em diante: lançamentos que já existem não mudam de valor.
alter table public.coin_settings
  add column if not exists pre_champion integer not null default 15 check (pre_champion >= 0);

update public.coin_settings set presence = 5, champion = 10, pre_champion = 15, mvp = 5, survey = 10 where id;

CREATE OR REPLACE FUNCTION public.special_racha_winners(p_event_id uuid)
 RETURNS TABLE(profile_id uuid, place integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  -- Mesma presença do ranking: confirmado na lista ou nos times da última geração.
  where exists (select 1 from public.attendance a where a.event_id = p_event_id and a.profile_id = player.id and a.status = 'confirmed')
     or exists (
       select 1 from public.team_members m join public.teams t on t.id = m.team_id
       where m.profile_id = player.id
         and t.generation_id = (select g.id from public.team_generations g where g.event_id = p_event_id order by g.generated_at desc limit 1))
  group by player.id
$function$;

CREATE OR REPLACE FUNCTION public.special_racha_winners(p_event_id uuid)
 RETURNS TABLE(profile_id uuid, place integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  -- Mesma presença do ranking: confirmado na lista ou nos times da última geração.
  where exists (select 1 from public.attendance a where a.event_id = p_event_id and a.profile_id = player.id and a.status = 'confirmed')
     or exists (
       select 1 from public.team_members m join public.teams t on t.id = m.team_id
       where m.profile_id = player.id
         and t.generation_id = (select g.id from public.team_generations g where g.event_id = p_event_id order by g.generated_at desc limit 1))
  group by player.id
$function$;

CREATE OR REPLACE FUNCTION public.coin_sync_event(p_event_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  s public.coin_settings%rowtype;
  e public.events%rowtype;
  v_final public.tournament_matches%rowtype;
  v_present uuid[];
  v_champions uuid[] := '{}';
  v_earns boolean;
begin
  select * into s from public.coin_settings;
  select * into e from public.events where id = p_event_id;
  if s.id is null or e.id is null then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('coin-event:' || p_event_id::text, 0));

  -- Mesma presença do ranking: confirmados + quem está nos times da última geração.
  select coalesce(array_agg(distinct x.profile_id), '{}') into v_present from (
    select a.profile_id from public.attendance a where a.event_id = p_event_id and a.status = 'confirmed'
    union
    select m.profile_id from public.team_members m
      join public.teams t on t.id = m.team_id
      where t.generation_id = (select g.id from public.team_generations g where g.event_id = p_event_id order by g.generated_at desc limit 1)
  ) x;

  v_earns := e.status = 'finished' and e.date >= s.starts_on and e.community = 'court';

  if v_earns and (e.is_mini_torneio or e.is_pre_torneio or e.special_rank_bonus) then
    select * into v_final from public.tournament_matches
      where event_id = p_event_id and stage = 'final' and score_a is not null and score_b is not null and score_a <> score_b
      limit 1;
    if v_final.id is not null then
      -- Quem de fato venceu a final (cobre substituto); sem esse registro, o time vencedor.
      select coalesce((select w.winning_profile_ids from public.match_wins w where w.match_id = v_final.id and cardinality(w.winning_profile_ids) > 0 limit 1),
        (select array_agg(m.profile_id) from public.team_members m
          where m.team_id = case when v_final.score_a > v_final.score_b then v_final.team_a_id else v_final.team_b_id end),
        '{}') into v_champions;
    end if;
  end if;
  -- Racha especial sem final: vale o 1º lugar da mesma conta que dá o bônus de ranking.
  if v_earns and e.special_rank_bonus and v_final.id is null then
    select coalesce(array_agg(w.profile_id), '{}') into v_champions
    from public.special_racha_winners(p_event_id) w where w.place = 1;
  end if;

  with desired as (
    select d.profile_id, d.kind, d.amount from (
      select u as profile_id, 'presence'::text as kind, s.presence as amount from unnest(v_present) u
        -- O racha grátis não rende moedas de presença.
        where not exists (select 1 from public.payments p where p.event_id = p_event_id and p.profile_id = u and p.paid and p.payment_source = 'coin')
      union all
      select distinct u, 'champion', case when e.is_pre_torneio then s.pre_champion else s.champion end from unnest(v_champions) u
      union all
      select distinct u, 'mvp', s.mvp from unnest(array[e.mvp_profile_id, e.mvp_profile_id_2]) u where u is not null
    ) d
    join public.profiles pr on pr.id = d.profile_id and pr.status = 'approved'
    where v_earns and d.amount > 0
  ), voided as (
    update public.coin_entries c set voided_at = now(), void_reason = 'Racha corrigido'
    where c.event_id = p_event_id and c.kind in ('presence', 'champion', 'mvp') and c.voided_at is null
      and not exists (select 1 from desired d where d.profile_id = c.profile_id and d.kind = c.kind)
    returning 1
  )
  insert into public.coin_entries (profile_id, kind, amount, event_id)
  select d.profile_id, d.kind, d.amount, p_event_id from desired d
  where not exists (select 1 from public.coin_entries c where c.event_id = p_event_id and c.profile_id = d.profile_id and c.kind = d.kind and c.voided_at is null);

  -- Bônus só é gasto se a pessoa jogar.
  update public.coin_entries c set voided_at = now(),
    void_reason = case when e.status = 'cancelled' then 'Racha cancelado: moedas devolvidas' else 'Não jogou: moedas devolvidas' end
  where c.event_id = p_event_id and c.kind = 'rank_boost' and c.voided_at is null
    and (e.status = 'cancelled' or (e.status = 'finished' and not (c.profile_id = any (v_present))));

  if e.status = 'cancelled' then
    update public.coin_entries c set event_id = null, note = 'Racha cancelado: voltou a ficar guardado'
    where c.event_id = p_event_id and c.kind = 'free_racha' and c.voided_at is null and not c.locked;
    update public.payments set paid = false, paid_at = null, amount = null, payment_source = 'cash'
    where event_id = p_event_id and payment_source = 'coin';
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.coin_on_event_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if tg_op = 'DELETE' then
    begin
      update public.coin_entries set event_id = null, note = 'Racha apagado: voltou a ficar guardado'
      where event_id = old.id and kind = 'free_racha' and voided_at is null and not locked;
      update public.coin_entries set voided_at = now(), void_reason = 'Racha apagado'
      where event_id = old.id and voided_at is null and kind <> 'free_racha';
    exception when others then
      raise warning 'moeda vpa: falha ao desfazer racha apagado %: %', old.id, sqlerrm;
    end;
    return old;
  end if;
  if (old.status, old.mvp_profile_id, old.mvp_profile_id_2, old.is_mini_torneio, old.is_pre_torneio, old.date, old.special_rank_bonus, old.counts_for_ranking)
     is distinct from (new.status, new.mvp_profile_id, new.mvp_profile_id_2, new.is_mini_torneio, new.is_pre_torneio, new.date, new.special_rank_bonus, new.counts_for_ranking) then
    perform public.coin_try_sync(new.id);
  end if;
  return new;
end;
$function$;
