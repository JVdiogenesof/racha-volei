-- Votação da galera para o Destaque e palpite do time campeão (20 moedas).
-- Aditivo: o site publicado antes deste arquivo continua funcionando igual.
-- Aplicar ANTES de publicar o código que usa estas funções.
--
-- Destaque: ao encerrar o racha abre uma votação de 24h para quem jogou (até 2 nomes,
--   sem votar em si). No fim, os 2 mais votados viram Destaque. Empate na última vaga ou
--   menos de 5 votantes: a organização escolhe. Escolha da organização sempre vale mais.
-- Palpite: um por pessoa confirmada, dos times prontos até 15 min depois (ou depois do
--   horário do racha, o que vier por último), e nunca depois do primeiro placar.
--
-- Desfazer: drop trigger events_open_mvp_poll on public.events; voltar coin_sync_event,
--   pending_event_notifications e trigger_due_notifications às versões anteriores
--   (sem os trechos de 'guess', racha_mvp_polls e close_mvp_polls).

create table if not exists public.racha_mvp_polls (
  event_id uuid primary key references public.events(id) on delete cascade,
  opened_at timestamptz not null default now(),
  closes_at timestamptz not null,
  closed_at timestamptz,
  -- decided: a votação escolheu; organizer: a organização já tinha escolhido.
  outcome text check (outcome in ('decided', 'tie', 'few_votes', 'organizer'))
);

create table if not exists public.racha_mvp_votes (
  event_id uuid not null references public.racha_mvp_polls(event_id) on delete cascade,
  voter_id uuid not null references public.profiles(id) on delete cascade,
  candidate_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, voter_id, candidate_id),
  check (voter_id <> candidate_id)
);
create index if not exists racha_mvp_votes_voter_idx on public.racha_mvp_votes (voter_id);
create index if not exists racha_mvp_votes_candidate_idx on public.racha_mvp_votes (candidate_id);

create table if not exists public.racha_guesses (
  event_id uuid not null references public.events(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, profile_id)
);
create index if not exists racha_guesses_profile_idx on public.racha_guesses (profile_id);
create index if not exists racha_guesses_team_idx on public.racha_guesses (team_id);

-- O app só lê (cada um o seu); gravar é só pelas funções abaixo.
alter table public.racha_mvp_polls enable row level security;
alter table public.racha_mvp_votes enable row level security;
alter table public.racha_guesses enable row level security;
revoke all on public.racha_mvp_polls, public.racha_mvp_votes, public.racha_guesses from anon, authenticated;
grant select on public.racha_mvp_polls, public.racha_mvp_votes, public.racha_guesses to authenticated;
drop policy if exists racha_mvp_polls_select on public.racha_mvp_polls;
create policy racha_mvp_polls_select on public.racha_mvp_polls for select to authenticated using ((select public.is_approved()));
drop policy if exists racha_mvp_votes_select_own on public.racha_mvp_votes;
create policy racha_mvp_votes_select_own on public.racha_mvp_votes for select to authenticated using (voter_id = (select auth.uid()));
drop policy if exists racha_guesses_select_own on public.racha_guesses;
create policy racha_guesses_select_own on public.racha_guesses for select to authenticated using (profile_id = (select auth.uid()));

-- Moedas do palpite.
alter table public.coin_settings add column if not exists guess_reward integer not null default 20 check (guess_reward >= 0);
alter table public.coin_entries drop constraint if exists coin_entries_kind_check;
alter table public.coin_entries add constraint coin_entries_kind_check
  check (kind in ('presence', 'champion', 'mvp', 'survey', 'copa_champion', 'adjust', 'free_racha', 'rank_boost', 'store_item',
    'punctual', 'mission_month', 'mission_weekend', 'profile_complete', 'referral', 'achievement', 'satisfaction', 'guess'));
create unique index if not exists coin_entries_guess_once on public.coin_entries (profile_id, event_id)
  where kind = 'guess' and voided_at is null;

/** Quem jogou: mesma regra do ranking (confirmados + times da última geração). */
create or replace function public.event_present_ids(p_event_id uuid)
returns uuid[] language sql stable security definer set search_path to 'public'
as $$
  select coalesce(array_agg(distinct x.profile_id), '{}') from (
    select a.profile_id from public.attendance a where a.event_id = p_event_id and a.status = 'confirmed'
    union
    select m.profile_id from public.team_members m join public.teams t on t.id = m.team_id
    where t.generation_id = (select g.id from public.team_generations g where g.event_id = p_event_id order by g.generated_at desc limit 1)
  ) x
$$;
revoke all on function public.event_present_ids(uuid) from public, anon, authenticated;

/** Time campeão, como na tela "Como foi o racha": final; em racha normal, mais vitórias e melhor saldo (pode empatar). */
create or replace function public.event_champion_teams(p_event_id uuid)
returns uuid[] language plpgsql stable security definer set search_path to 'public'
as $$
declare
  e public.events%rowtype;
  v_winner uuid;
  v_teams uuid[];
begin
  select * into e from public.events where id = p_event_id;
  if e.id is null or e.status <> 'finished' then return '{}'; end if;
  if e.is_mini_torneio or e.is_pre_torneio then
    select case when m.score_a > m.score_b then m.team_a_id else m.team_b_id end into v_winner
    from public.tournament_matches m
    where m.event_id = p_event_id and m.stage = 'final' and m.score_a is not null and m.score_b is not null and m.score_a <> m.score_b
    limit 1;
    return case when v_winner is null then '{}'::uuid[] else array[v_winner] end;
  end if;
  with side as (
    select w.team_id, 1 as win, case when w.loser_team_id is null then 0 else coalesce(w.winner_score - w.loser_score, 0) end as balance
    from public.match_wins w where w.event_id = p_event_id
    union all
    select w.loser_team_id, 0, coalesce(w.loser_score - w.winner_score, 0)
    from public.match_wins w where w.event_id = p_event_id and w.loser_team_id is not null
  ), ranked as (
    select s.team_id, sum(s.win) as wins, rank() over (order by sum(s.win) desc, sum(s.balance) desc) as place
    from side s group by s.team_id
  )
  select coalesce(array_agg(team_id), '{}') into v_teams from ranked where place = 1 and wins > 0;
  return v_teams;
end;
$$;
revoke all on function public.event_champion_teams(uuid) from public, anon, authenticated;

-- ───────── Palpite ─────────

/** Até quando dá para palpitar; vazio se não há times ou se já fechou de vez (placar, racha encerrado). */
create or replace function public.event_guess_deadline(p_event_id uuid)
returns timestamptz language sql stable security definer set search_path to 'public'
as $$
  select greatest(g.generated_at, (e.date + e.time) at time zone 'America/Fortaleza') + interval '15 minutes'
  from public.events e
  join lateral (select x.generated_at from public.team_generations x where x.event_id = e.id order by x.generated_at desc limit 1) g on true
  where e.id = p_event_id and e.status in ('open', 'teams_generated', 'in_progress')
    and not exists (select 1 from public.match_wins w where w.event_id = e.id)
    and not exists (select 1 from public.tournament_matches m where m.event_id = e.id and (m.score_a is not null or m.score_b is not null))
$$;
revoke all on function public.event_guess_deadline(uuid) from public, anon, authenticated;

create or replace function public.save_champion_guess(p_event_id uuid, p_team_id uuid)
returns void language plpgsql security definer set search_path to 'public'
as $$
declare
  v_me uuid := auth.uid();
  v_deadline timestamptz;
begin
  if v_me is null then raise exception 'Entre na sua conta.'; end if;
  if not exists (select 1 from public.profiles where id = v_me and status = 'approved') then
    raise exception 'O palpite é liberado para membros do VPA.';
  end if;
  if not exists (select 1 from public.attendance where event_id = p_event_id and profile_id = v_me and status = 'confirmed') then
    raise exception 'O palpite é só para quem está confirmado neste racha.';
  end if;
  v_deadline := public.event_guess_deadline(p_event_id);
  if v_deadline is null or now() >= v_deadline then raise exception 'O prazo do palpite já passou.'; end if;
  if not exists (
    select 1 from public.teams t where t.id = p_team_id
      and t.generation_id = (select g.id from public.team_generations g where g.event_id = p_event_id order by g.generated_at desc limit 1)
  ) then
    raise exception 'Os times mudaram. Abra a tela de novo e escolha outra vez.';
  end if;
  insert into public.racha_guesses (event_id, profile_id, team_id) values (p_event_id, v_me, p_team_id)
  on conflict (event_id, profile_id) do update set team_id = excluded.team_id, created_at = now();
end;
$$;
revoke all on function public.save_champion_guess(uuid, uuid) from public, anon;
grant execute on function public.save_champion_guess(uuid, uuid) to authenticated;

/** Tudo que o cartão do palpite mostra. A contagem por time só aparece depois do próprio palpite ou do prazo. */
create or replace function public.champion_guess_state(p_event_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public'
as $$
declare
  v_me uuid := auth.uid();
  v_deadline timestamptz := public.event_guess_deadline(p_event_id);
  v_open boolean;
  v_mine uuid;
  v_generation uuid;
begin
  if not public.is_approved() then return null; end if;
  v_open := v_deadline is not null and now() < v_deadline;
  select g.id into v_generation from public.team_generations g where g.event_id = p_event_id order by g.generated_at desc limit 1;
  select x.team_id into v_mine from public.racha_guesses x join public.teams t on t.id = x.team_id
  where x.event_id = p_event_id and x.profile_id = v_me and t.generation_id = v_generation;
  return jsonb_build_object(
    'open', v_open,
    'closes_at', case when v_open then v_deadline end,
    'can_guess', v_open
      and exists (select 1 from public.profiles where id = v_me and status = 'approved')
      and exists (select 1 from public.attendance where event_id = p_event_id and profile_id = v_me and status = 'confirmed'),
    'my_team_id', v_mine,
    'reward', (select guess_reward from public.coin_settings),
    'counts', case when not v_open or v_mine is not null then (
      select coalesce(jsonb_object_agg(c.team_id, c.n), '{}'::jsonb) from (
        select x.team_id, count(*) as n from public.racha_guesses x join public.teams t on t.id = x.team_id
        where x.event_id = p_event_id and t.generation_id = v_generation group by x.team_id) c) end,
    'champions', to_jsonb(public.event_champion_teams(p_event_id)),
    'winners', (select coalesce(jsonb_agg(p.full_name order by p.full_name), '[]'::jsonb)
      from public.coin_entries c join public.profiles p on p.id = c.profile_id
      where c.event_id = p_event_id and c.kind = 'guess' and c.voided_at is null)
  );
end;
$$;
revoke all on function public.champion_guess_state(uuid) from public, anon;
grant execute on function public.champion_guess_state(uuid) to authenticated;

-- ───────── Votação do Destaque ─────────

create or replace function public.open_mvp_poll()
returns trigger language plpgsql security definer set search_path to 'public'
as $$
begin
  begin
    if new.date >= (now() at time zone 'America/Fortaleza')::date - 2 then
      insert into public.racha_mvp_polls (event_id, closes_at) values (new.id, now() + interval '24 hours')
      on conflict (event_id) do nothing;
    end if;
  exception when others then
    raise warning 'votacao do destaque: falha ao abrir %: %', new.id, sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function public.open_mvp_poll() from public, anon, authenticated;
drop trigger if exists events_open_mvp_poll on public.events;
create trigger events_open_mvp_poll after update of status on public.events
  for each row when (new.status = 'finished' and old.status is distinct from new.status)
  execute function public.open_mvp_poll();

create or replace function public.cast_mvp_votes(p_event_id uuid, p_candidates uuid[])
returns void language plpgsql security definer set search_path to 'public'
as $$
declare
  v_me uuid := auth.uid();
  v_present uuid[];
  v_picks uuid[];
begin
  if v_me is null then raise exception 'Entre na sua conta.'; end if;
  -- Trava a votação: um voto não pode entrar no meio do encerramento.
  perform 1 from public.racha_mvp_polls p join public.events e on e.id = p.event_id
  where p.event_id = p_event_id and p.closed_at is null and now() < p.closes_at
    and e.status = 'finished' and e.mvp_profile_id is null and e.mvp_profile_id_2 is null
  for share of p;
  if not found then raise exception 'O prazo da votação já passou.'; end if;
  select coalesce(array_agg(distinct c), '{}') into v_picks from unnest(p_candidates) c where c is not null;
  if cardinality(v_picks) not between 1 and 2 then raise exception 'Escolha 1 ou 2 jogadores.'; end if;
  if v_me = any (v_picks) then raise exception 'Escolha outra pessoa: não dá para votar em si.'; end if;
  v_present := public.event_present_ids(p_event_id);
  if not (v_me = any (v_present)) or not exists (select 1 from public.profiles where id = v_me and status in ('approved', 'guest', 'visitor')) then
    raise exception 'Só quem está na lista deste racha pode votar.';
  end if;
  if not (v_picks <@ v_present) then raise exception 'Escolha alguém que jogou este racha.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('mvp-vote:' || p_event_id::text || v_me::text, 0));
  delete from public.racha_mvp_votes where event_id = p_event_id and voter_id = v_me;
  insert into public.racha_mvp_votes (event_id, voter_id, candidate_id) select p_event_id, v_me, c from unnest(v_picks) c;
end;
$$;
revoke all on function public.cast_mvp_votes(uuid, uuid[]) from public, anon;
grant execute on function public.cast_mvp_votes(uuid, uuid[]) to authenticated;

/** O que o cartão da votação mostra. O voto é secreto; a apuração parcial só a organização vê. */
create or replace function public.mvp_poll_state(p_event_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public'
as $$
declare
  v_me uuid := auth.uid();
  p public.racha_mvp_polls%rowtype;
  v_open boolean;
begin
  if not public.is_approved() then return null; end if;
  select * into p from public.racha_mvp_polls where event_id = p_event_id;
  if p.event_id is null then return null; end if;
  select p.closed_at is null and now() < p.closes_at and e.mvp_profile_id is null and e.mvp_profile_id_2 is null
    into v_open from public.events e where e.id = p_event_id;
  return jsonb_build_object(
    'open', v_open,
    'closes_at', p.closes_at,
    'outcome', p.outcome,
    'can_vote', v_open and v_me = any (public.event_present_ids(p_event_id)),
    'my_votes', (select coalesce(jsonb_agg(v.candidate_id), '[]'::jsonb) from public.racha_mvp_votes v where v.event_id = p_event_id and v.voter_id = v_me),
    'voters', (select count(distinct v.voter_id) from public.racha_mvp_votes v where v.event_id = p_event_id),
    'tally', case when public.is_organizer() then (
      select coalesce(jsonb_agg(jsonb_build_object('profile_id', t.candidate_id, 'votes', t.n) order by t.n desc, t.candidate_id), '[]'::jsonb)
      from (select v.candidate_id, count(*) as n from public.racha_mvp_votes v where v.event_id = p_event_id group by v.candidate_id) t) end
  );
end;
$$;
revoke all on function public.mvp_poll_state(uuid) from public, anon;
grant execute on function public.mvp_poll_state(uuid) to authenticated;

/** Encerra as votações vencidas (chamada pela tarefa de 2 em 2 minutos). */
create or replace function public.close_mvp_polls()
returns void language plpgsql security definer set search_path to 'public'
as $$
declare
  p record;
  v_first uuid;
  v_second uuid;
  v_picks uuid[];
  v_outcome text;
begin
  for p in
    select q.event_id, e.mvp_profile_id, e.mvp_profile_id_2 from public.racha_mvp_polls q
    join public.events e on e.id = q.event_id
    where q.closed_at is null and q.closes_at <= now()
    for update of q, e skip locked
  loop
    v_picks := '{}';
    if p.mvp_profile_id is not null or p.mvp_profile_id_2 is not null then
      v_outcome := 'organizer';
    elsif (select count(distinct v.voter_id) from public.racha_mvp_votes v where v.event_id = p.event_id) < 5 then
      v_outcome := 'few_votes';
    else
      -- Só entra quem está entre os 2 primeiros sem empate na última vaga.
      select coalesce(array_agg(t.candidate_id order by t.n desc, t.candidate_id), '{}') into v_picks from (
        select c.candidate_id, c.n, count(*) over (order by c.n desc range unbounded preceding) as upto
        from (select v.candidate_id, count(*) as n from public.racha_mvp_votes v where v.event_id = p.event_id group by v.candidate_id) c
      ) t where t.upto <= 2;
      v_first := v_picks[1];
      v_second := v_picks[2];
      v_outcome := case when v_second is null then 'tie' else 'decided' end;
      if v_first is not null then
        update public.events set mvp_profile_id = v_first, mvp_profile_id_2 = v_second where id = p.event_id;
      end if;
    end if;
    update public.racha_mvp_polls set closed_at = now(), outcome = v_outcome where event_id = p.event_id;
  end loop;
end;
$$;
revoke all on function public.close_mvp_polls() from public, anon, authenticated;

-- ───────── Funções que já existiam, com o trecho novo ─────────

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
      select coalesce((select w.winning_profile_ids from public.match_wins w where w.match_id = v_final.id and cardinality(w.winning_profile_ids) > 0 limit 1),
        (select array_agg(m.profile_id) from public.team_members m
          where m.team_id = case when v_final.score_a > v_final.score_b then v_final.team_a_id else v_final.team_b_id end),
        '{}') into v_champions;
    end if;
  end if;
  if v_earns and e.special_rank_bonus and v_final.id is null then
    select coalesce(array_agg(w.profile_id), '{}') into v_champions
    from public.special_racha_winners(p_event_id) w where w.place = 1;
  end if;

  update public.coin_entries c set voided_at = now(), void_reason = 'Racha corrigido'
  where c.event_id = p_event_id and c.kind = 'champion' and c.voided_at is null and not c.locked and v_earns
    and c.amount <> case when e.is_pre_torneio then s.pre_champion when e.special_rank_bonus then s.special_champion else s.champion end;

  with desired as (
    select d.profile_id, d.kind, d.amount from (
      select u as profile_id, 'presence'::text as kind, s.presence as amount from unnest(v_present) u
        where not exists (select 1 from public.payments p where p.event_id = p_event_id and p.profile_id = u and p.paid and p.payment_source = 'coin')
      union all
      select distinct u, 'champion', case when e.is_pre_torneio then s.pre_champion when e.special_rank_bonus then s.special_champion else s.champion end from unnest(v_champions) u
      union all
      select distinct u, 'mvp', s.mvp from unnest(array[e.mvp_profile_id, e.mvp_profile_id_2]) u where u is not null
      union all
      select p.profile_id, 'punctual', s.punctual_reward from public.event_punctual p
        where p.event_id = p_event_id and not p.late and p.profile_id = any (v_present) and e.date >= s.missions_start
      union all
      -- Acertou o time campeão no palpite e jogou o racha.
      select g.profile_id, 'guess', s.guess_reward from public.racha_guesses g
        where v_earns and g.event_id = p_event_id and g.profile_id = any (v_present)
          and g.team_id = any (public.event_champion_teams(p_event_id))
    ) d
    join public.profiles pr on pr.id = d.profile_id and pr.status = 'approved'
    where v_earns and d.amount > 0
  ), voided as (
    update public.coin_entries c set voided_at = now(), void_reason = 'Racha corrigido'
    where c.event_id = p_event_id and c.kind in ('presence', 'champion', 'mvp', 'punctual', 'guess') and c.voided_at is null
      and not exists (select 1 from desired d where d.profile_id = c.profile_id and d.kind = c.kind)
    returning 1
  )
  insert into public.coin_entries (profile_id, kind, amount, event_id)
  select d.profile_id, d.kind, d.amount, p_event_id from desired d
  where not exists (select 1 from public.coin_entries c where c.event_id = p_event_id and c.profile_id = d.profile_id and c.kind = d.kind and c.voided_at is null);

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
  perform public.coin_try_missions();
end;
$function$;

revoke all on function public.coin_sync_event(uuid) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.pending_event_notifications()
 RETURNS TABLE(event_id uuid, kind text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with active as (
    select
      e.*,
      ((e.date + coalesce(e.time, time '00:00')) at time zone 'America/Fortaleza') as starts_at,
      ((e.date - 1 + time '19:00') at time zone 'America/Fortaleza') as eve_at,
      (select count(*) from public.attendance a where a.event_id = e.id and a.status = 'confirmed') as confirmed
    from public.events e
    where e.status in ('open', 'teams_generated')
      and e.date >= (now() at time zone 'America/Fortaleza')::date - 1
  ),
  candidates as (
    select id, 'list_opening_soon'::text as kind from active
    where not invite_only and registration_opens_at is not null
      and now() >= registration_opens_at - interval '30 minutes'
      and now() < registration_opens_at - interval '20 minutes'
    union all
    select id, 'list_open' from active
    where not invite_only and registration_opens_at is not null
      and now() >= registration_opens_at
      and now() < registration_opens_at + interval '20 minutes'
      and confirmed < max_players
    union all
    select id, 'lote2_open' from active
    where not invite_only and second_batch_opens_at is not null and first_batch_spots is not null
      and now() >= second_batch_opens_at
      and now() < second_batch_opens_at + interval '20 minutes'
      and confirmed < max_players
    union all
    select id, 'lote1_full' from active
    where second_batch_opens_at is not null and first_batch_spots is not null
      and now() < second_batch_opens_at
      and confirmed >= least(first_batch_spots, max_players)
      and confirmed < max_players
    union all
    select id, 'list_full' from active
    where confirmed >= max_players
      and (second_batch_opens_at is null or now() >= second_batch_opens_at)
      and now() < starts_at
    union all
    select id, 'last_spots' from active
    where not invite_only and (registration_opens_at is null or now() >= registration_opens_at)
      and (second_batch_opens_at is null or now() >= second_batch_opens_at)
      and max_players - confirmed between 1 and 3
      and confirmed > 0
      and now() < starts_at - interval '3 hours'
    union all
    select id, 'reminder_eve' from active
    where now() >= eve_at and now() < eve_at + interval '3 hours' and now() < starts_at and confirmed > 0
    union all
    select id, 'reminder_day' from active
    where now() >= starts_at - interval '2 hours' and now() < starts_at - interval '1 hour' and confirmed > 0
    union all
    -- Racha dos classificados: quem foi chamado(a) da reserva e quem perdeu a vaga.
    select t.id, 'invite_called:' || a.profile_id from active t
    join public.attendance a on a.event_id = t.id and a.status = 'confirmed'
    where t.invite_only and t.payment_deadline is not null
      and a.confirmed_at > t.payment_deadline and now() < a.confirmed_at + interval '2 hours'
      and not exists (select 1 from public.payments y where y.event_id = t.id and y.profile_id = a.profile_id and y.paid)
    union all
    select t.id, 'invite_removed:' || a.profile_id from active t
    join public.attendance a on a.event_id = t.id and a.status = 'declined'
    where t.invite_only and a.unpaid_removed_at > now() - interval '2 hours'
    union all
    -- Votação do Destaque encerrada: resultado para quem jogou, ou aviso para a organização escolher.
    select p.event_id, case when p.outcome = 'decided' then 'mvp_result' else 'mvp_pick' end
    from public.racha_mvp_polls p
    where p.closed_at > now() - interval '2 hours' and p.outcome in ('decided', 'tie', 'few_votes')
  )
  select c.id as event_id, c.kind
  from candidates c
  where not exists (
    select 1 from public.notification_dispatches d where d.event_id = c.id and d.kind = c.kind
  );
$function$;

revoke all on function public.pending_event_notifications() from public, anon, authenticated;
grant execute on function public.pending_event_notifications() to service_role;

CREATE OR REPLACE FUNCTION public.trigger_due_notifications()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_secret text;
begin
  -- Encerra votações do Destaque vencidas. Um erro aqui não segura os avisos de lista.
  begin
    perform public.close_mvp_polls();
  exception when others then
    raise warning 'votacao do destaque: falha ao encerrar: %', sqlerrm;
  end;
  if not exists (select 1 from public.pending_event_notifications()) then
    return;
  end if;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'notifications_cron_secret';
  if v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := 'https://rachavoleiporamor.com.br/api/cron/notifications',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
end;
$function$;

revoke all on function public.trigger_due_notifications() from public, anon, authenticated;
