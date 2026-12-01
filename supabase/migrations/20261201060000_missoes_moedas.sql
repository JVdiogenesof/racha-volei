-- Missões das Moedas VPA (aprovadas em 01/12/2026):
--   4 rachas no mês +15, sábado e domingo do mesmo fim de semana +5,
--   chegar no horário +2 (chamada do racha), perfil completo +10 (uma vez),
--   chamar um novato que jogue 2 rachas +20 (a administração marca quem indicou),
--   conquista nova do Ouro para cima +5 a +30.
-- Aditiva. As missões valem para rachas a partir de missions_start.

alter table public.coin_settings
  add column if not exists missions_start date not null default date '2026-12-01',
  add column if not exists month_goal integer not null default 4 check (month_goal > 0),
  add column if not exists month_reward integer not null default 15 check (month_reward >= 0),
  add column if not exists weekend_reward integer not null default 5 check (weekend_reward >= 0),
  add column if not exists punctual_reward integer not null default 2 check (punctual_reward >= 0),
  add column if not exists profile_reward integer not null default 10 check (profile_reward >= 0),
  add column if not exists referral_reward integer not null default 20 check (referral_reward >= 0),
  add column if not exists referral_goal integer not null default 2 check (referral_goal > 0),
  add column if not exists ach_gold integer not null default 5 check (ach_gold >= 0),
  add column if not exists ach_platinum integer not null default 10 check (ach_platinum >= 0),
  add column if not exists ach_diamond integer not null default 15 check (ach_diamond >= 0),
  add column if not exists ach_ruby integer not null default 20 check (ach_ruby >= 0),
  add column if not exists ach_legend integer not null default 30 check (ach_legend >= 0);

-- Que missão o lançamento pagou: 'month:2026-12', 'weekend:2026-12-05'...
alter table public.coin_entries add column if not exists ref text;
alter table public.coin_entries drop constraint if exists coin_entries_kind_check;
alter table public.coin_entries add constraint coin_entries_kind_check
  check (kind in ('presence', 'champion', 'mvp', 'survey', 'copa_champion', 'adjust', 'free_racha', 'rank_boost', 'store_item',
    'punctual', 'mission_month', 'mission_weekend', 'profile_complete', 'referral', 'achievement'));
create unique index if not exists coin_entries_ref_once on public.coin_entries (profile_id, kind, ref)
  where ref is not null and voided_at is null;
drop index if exists public.coin_entries_event_once;
create unique index coin_entries_event_once on public.coin_entries (profile_id, kind, event_id)
  where voided_at is null and not locked and kind in ('presence', 'champion', 'mvp', 'free_racha', 'rank_boost', 'punctual');

-- Chamada do racha: quem chegou no horário.
create table if not exists public.event_punctual (
  event_id uuid not null references public.events(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  marked_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (event_id, profile_id)
);
alter table public.event_punctual enable row level security;
revoke all on public.event_punctual from anon, authenticated;
grant select, insert, delete on public.event_punctual to authenticated;
drop policy if exists event_punctual_select on public.event_punctual;
create policy event_punctual_select on public.event_punctual for select to authenticated using (public.is_organizer());
drop policy if exists event_punctual_insert on public.event_punctual;
create policy event_punctual_insert on public.event_punctual for insert to authenticated
  with check (public.is_organizer() and marked_by = (select auth.uid()) and profile_id <> (select auth.uid()));
drop policy if exists event_punctual_delete on public.event_punctual;
create policy event_punctual_delete on public.event_punctual for delete to authenticated using (public.is_organizer());

-- Quem indicou a pessoa. Cada um edita o próprio perfil, então a trava é aqui.
alter table public.profiles add column if not exists invited_by uuid references public.profiles(id) on delete set null;

create or replace function public.guard_invited_by()
returns trigger language plpgsql security definer set search_path = public as $function$
begin
  if tg_op = 'UPDATE' then
    if new.invited_by is not distinct from old.invited_by then return new; end if;
    -- Apagar o perfil de quem indicou zera o campo sozinho.
    if new.invited_by is null and not exists (select 1 from public.profiles where id = old.invited_by) then return new; end if;
  elsif new.invited_by is null then
    return new;
  end if;
  if auth.uid() is not null and not public.is_full_organizer() then
    raise exception 'Só a administração marca quem indicou.';
  end if;
  if new.invited_by = new.id then raise exception 'A pessoa não pode indicar a si mesma.'; end if;
  return new;
end;
$function$;
revoke all on function public.guard_invited_by() from public, anon, authenticated;
drop trigger if exists guard_invited_by on public.profiles;
create trigger guard_invited_by before insert or update of invited_by on public.profiles
  for each row execute function public.guard_invited_by();

-- Missões que dependem dos rachas: recalculadas por inteiro (corrigir um racha corrige a missão).
create or replace function public.coin_sync_missions()
returns void language plpgsql security definer set search_path = public as $function$
declare
  s public.coin_settings%rowtype;
begin
  select * into s from public.coin_settings;
  if s.id is null then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('coin-missions', 0));

  drop table if exists pg_temp.coin_desired;
  create temp table coin_desired on commit drop as
  with finished as (
    select e.id, e.date from public.events e where e.community = 'court' and e.status = 'finished'
  ),
  latest as (
    select distinct on (g.event_id) g.id, g.event_id from public.team_generations g
    join finished f on f.id = g.event_id order by g.event_id, g.generated_at desc
  ),
  presence as (
    select a.event_id, a.profile_id from public.attendance a join finished f on f.id = a.event_id where a.status = 'confirmed'
    union
    select l.event_id, m.profile_id from latest l
    join public.teams t on t.generation_id = l.id join public.team_members m on m.team_id = t.id
  ),
  played as (
    select p.profile_id, f.id as event_id, f.date from presence p join finished f on f.id = p.event_id
  ),
  valid as (
    select * from played where date >= greatest(s.missions_start, s.starts_on)
  ),
  wanted as (
    select v.profile_id, 'mission_month'::text as kind, 'month:' || to_char(v.date, 'YYYY-MM') as ref, s.month_reward as amount
    from valid v group by v.profile_id, to_char(v.date, 'YYYY-MM') having count(distinct v.event_id) >= s.month_goal
    union all
    select distinct a.profile_id, 'mission_weekend', 'weekend:' || a.date::text, s.weekend_reward
    from valid a join valid b on b.profile_id = a.profile_id and b.date = a.date + 1
    where extract(isodow from a.date) = 6
    union all
    -- Novato de verdade: o primeiro racha dele já é da época das missões.
    select p.invited_by, 'referral', 'referral:' || p.id::text, s.referral_reward
    from public.profiles p join played x on x.profile_id = p.id
    where p.invited_by is not null
    group by p.id, p.invited_by
    having count(distinct x.event_id) >= s.referral_goal and min(x.date) >= s.missions_start
  )
  select w.profile_id, w.kind, w.ref, w.amount from wanted w
  join public.profiles pr on pr.id = w.profile_id and pr.status = 'approved'
  where w.amount > 0;

  update public.coin_entries c set voided_at = now(), void_reason = 'Missão desfeita por correção'
  where c.kind in ('mission_month', 'mission_weekend', 'referral') and c.voided_at is null
    and not exists (select 1 from coin_desired d where d.profile_id = c.profile_id and d.kind = c.kind and d.ref = c.ref)
    -- Quem saiu do grupo não perde o que já tinha ganho.
    and exists (select 1 from public.profiles p where p.id = c.profile_id and p.status = 'approved');

  insert into public.coin_entries (profile_id, kind, amount, ref)
  select d.profile_id, d.kind, d.amount, d.ref from coin_desired d
  where not exists (select 1 from public.coin_entries c where c.profile_id = d.profile_id and c.kind = d.kind and c.ref = d.ref and c.voided_at is null);

  drop table coin_desired;
end;
$function$;

create or replace function public.coin_try_missions()
returns void language plpgsql security definer set search_path = public as $function$
begin
  perform public.coin_sync_missions();
exception when others then
  raise warning 'moeda vpa: falha ao recalcular as missões: %', sqlerrm;
end;
$function$;

-- Perfil completo: foto, telefone, nascimento e autoavaliação nas 6 notas. Paga uma vez e não volta atrás.
create or replace function public.coin_sync_profile(p_profile uuid)
returns void language plpgsql security definer set search_path = public as $function$
begin
  insert into public.coin_entries (profile_id, kind, amount, ref)
  select p.id, 'profile_complete', s.profile_reward, 'profile'
  from public.profiles p cross join public.coin_settings s
  where p.id = p_profile and p.status = 'approved' and s.profile_reward > 0
    and coalesce(p.avatar_url, '') <> '' and coalesce(p.phone, '') <> '' and p.birthdate is not null
    and (select count(distinct r.category) from public.self_ratings r where r.profile_id = p.id) >= 6
    -- Uma vez na vida, mesmo que a administração tenha desfeito o lançamento.
    and not exists (select 1 from public.coin_entries c where c.profile_id = p.id and c.kind = 'profile_complete');
end;
$function$;

create or replace function public.coin_on_profile_change()
returns trigger language plpgsql security definer set search_path = public as $function$
begin
  begin
    perform public.coin_sync_profile(case when tg_table_name = 'profiles' then (to_jsonb(new) ->> 'id') else (to_jsonb(new) ->> 'profile_id') end::uuid);
    if tg_table_name = 'profiles' and tg_op = 'UPDATE' then
      if (to_jsonb(new) ->> 'invited_by') is distinct from (to_jsonb(old) ->> 'invited_by')
         or (to_jsonb(new) ->> 'status') is distinct from (to_jsonb(old) ->> 'status') then
        perform public.coin_try_missions();
      end if;
    end if;
  exception when others then
    raise warning 'moeda vpa: falha no gatilho do perfil: %', sqlerrm;
  end;
  return null;
end;
$function$;

drop trigger if exists coin_profile_complete on public.profiles;
create trigger coin_profile_complete after insert or update of avatar_url, phone, birthdate, status, invited_by on public.profiles
  for each row execute function public.coin_on_profile_change();
drop trigger if exists coin_self_ratings on public.self_ratings;
create trigger coin_self_ratings after insert or update on public.self_ratings
  for each row execute function public.coin_on_profile_change();

create or replace function public.coin_on_punctual_change()
returns trigger language plpgsql security definer set search_path = public as $function$
declare
  v_event uuid := case when tg_op = 'DELETE' then old.event_id else new.event_id end;
begin
  if exists (select 1 from public.events where id = v_event and status = 'finished') then
    perform public.coin_try_sync(v_event);
  end if;
  return null;
end;
$function$;
drop trigger if exists coin_punctual on public.event_punctual;
create trigger coin_punctual after insert or delete on public.event_punctual
  for each row execute function public.coin_on_punctual_change();

create or replace function public.coin_on_event_removed()
returns trigger language plpgsql security definer set search_path = public as $function$
begin
  perform public.coin_try_missions();
  return null;
end;
$function$;
drop trigger if exists coin_event_removed on public.events;
create trigger coin_event_removed after delete on public.events
  for each statement execute function public.coin_on_event_removed();

-- Conquistas pagam só do que for conquistado daqui para frente: aqui fica o que já existia.
create table if not exists public.coin_achievement_baseline (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  level_id text not null,
  primary key (profile_id, level_id)
);
alter table public.coin_achievement_baseline enable row level security;
revoke all on public.coin_achievement_baseline from anon, authenticated;

-- Só o servidor do app chama: é ele quem calcula as conquistas.
create or replace function public.coin_award_achievements(p_profile uuid, p_levels text[])
returns integer language plpgsql security definer set search_path = public as $function$
declare
  v_count integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('coin:' || p_profile::text, 0));
  insert into public.coin_entries (profile_id, kind, amount, ref)
  select p.id, 'achievement', x.amount, 'achievement:' || x.level_id
  from public.profiles p
  cross join public.coin_settings s
  cross join lateral (
    select l as level_id,
      case split_part(l, '-', 2)
        when 'gold' then s.ach_gold when 'legend' then s.ach_platinum when 'diamond' then s.ach_diamond
        when 'ruby' then s.ach_ruby when 'mythic' then s.ach_legend else 0 end as amount
    from (select distinct unnest(p_levels) as l) u
    where l ~ '^[a-z]+-(gold|legend|diamond|ruby|mythic)$' and l not like 'maestro-%'
  ) x
  where p.id = p_profile and p.status = 'approved' and x.amount > 0
    and not exists (select 1 from public.coin_achievement_baseline b where b.profile_id = p.id and b.level_id = x.level_id)
    and not exists (select 1 from public.coin_entries c where c.profile_id = p.id and c.kind = 'achievement' and c.ref = 'achievement:' || x.level_id);
  get diagnostics v_count = row_count;
  return v_count;
end;
$function$;

revoke all on function public.coin_sync_missions() from public, anon, authenticated;
revoke all on function public.coin_try_missions() from public, anon, authenticated;
revoke all on function public.coin_sync_profile(uuid) from public, anon, authenticated;
revoke all on function public.coin_on_profile_change() from public, anon, authenticated;
revoke all on function public.coin_on_punctual_change() from public, anon, authenticated;
revoke all on function public.coin_on_event_removed() from public, anon, authenticated;
revoke all on function public.coin_award_achievements(uuid, text[]) from public, anon, authenticated;
grant execute on function public.coin_award_achievements(uuid, text[]) to service_role;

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

  update public.coin_entries c set voided_at = now(), void_reason = 'Racha corrigido'
  where c.event_id = p_event_id and c.kind = 'champion' and c.voided_at is null and not c.locked and v_earns
    and c.amount <> case when e.is_pre_torneio then s.pre_champion when e.special_rank_bonus then s.special_champion else s.champion end;

  with desired as (
    select d.profile_id, d.kind, d.amount from (
      select u as profile_id, 'presence'::text as kind, s.presence as amount from unnest(v_present) u
        -- O racha grátis não rende moedas de presença.
        where not exists (select 1 from public.payments p where p.event_id = p_event_id and p.profile_id = u and p.paid and p.payment_source = 'coin')
      union all
      select distinct u, 'champion', case when e.is_pre_torneio then s.pre_champion when e.special_rank_bonus then s.special_champion else s.champion end from unnest(v_champions) u
      union all
      select distinct u, 'mvp', s.mvp from unnest(array[e.mvp_profile_id, e.mvp_profile_id_2]) u where u is not null
      union all
      -- Chegou no horário: marcado na chamada do racha e de fato jogou.
      select p.profile_id, 'punctual', s.punctual_reward from public.event_punctual p
        where p.event_id = p_event_id and p.profile_id = any (v_present) and e.date >= s.missions_start
    ) d
    join public.profiles pr on pr.id = d.profile_id and pr.status = 'approved'
    where v_earns and d.amount > 0
  ), voided as (
    update public.coin_entries c set voided_at = now(), void_reason = 'Racha corrigido'
    where c.event_id = p_event_id and c.kind in ('presence', 'champion', 'mvp', 'punctual') and c.voided_at is null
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
  perform public.coin_try_missions();
end;
$function$;

-- Quem já está com o perfil completo recebe os +10 agora.
select public.coin_sync_profile(id) from public.profiles where status = 'approved';
select public.coin_sync_missions();
