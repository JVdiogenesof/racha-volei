-- Chamada do racha com horario de chegada: ate 15 minutos depois do inicio = no horario (ganha moedas);
-- depois disso = atrasado (nao ganha). A tolerancia fica em coin_settings.punctual_grace_minutes.
-- Aditivo: marcas antigas ficam "no horario" (late = false, arrived_at vazio), entao nada que ja foi pago muda.
-- Desfazer: voltar coin_sync_event sem "and not p.late" e dropar o gatilho e as colunas novas.

alter table public.coin_settings
  add column if not exists punctual_grace_minutes integer not null default 15 check (punctual_grace_minutes between 0 and 120);

alter table public.event_punctual
  add column if not exists arrived_at timestamptz,
  add column if not exists late boolean not null default false;

-- Calcula o atraso no banco, para a tela nao decidir sozinha.
create or replace function public.event_punctual_set_late()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
declare
  v_start timestamptz;
  v_grace integer;
begin
  if tg_op = 'INSERT' and new.arrived_at is null then
    new.arrived_at := now();
  end if;
  select ((e.date + e.time)::timestamp at time zone 'America/Fortaleza') into v_start
  from public.events e where e.id = new.event_id and e.time is not null;
  select coalesce(s.punctual_grace_minutes, 15) into v_grace from public.coin_settings s limit 1;
  new.late := v_start is not null and new.arrived_at is not null
    and new.arrived_at > v_start + make_interval(mins => coalesce(v_grace, 15));
  return new;
end;
$function$;
revoke execute on function public.event_punctual_set_late() from public, anon, authenticated;

drop trigger if exists event_punctual_late on public.event_punctual;
create trigger event_punctual_late before insert or update of arrived_at on public.event_punctual
  for each row execute function public.event_punctual_set_late();

-- Organizador ajusta o horario de quem foi marcado depois (so essa coluna).
grant update (arrived_at) on public.event_punctual to authenticated;
drop policy if exists event_punctual_update on public.event_punctual;
create policy event_punctual_update on public.event_punctual for update to authenticated
  using (public.is_organizer()) with check (public.is_organizer());

-- Mudar o atraso refaz as moedas (inclui UPDATE).
drop trigger if exists coin_punctual on public.event_punctual;
create trigger coin_punctual after insert or delete or update of arrived_at, late on public.event_punctual
  for each row execute function public.coin_on_punctual_change();

-- Mesma funcao de antes, so a moeda de pontualidade passa a exigir "nao atrasado".
create or replace function public.coin_sync_event(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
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
      -- Chegou no horário: marcado na chamada, dentro da tolerância, e de fato jogou. Atrasado não ganha.
      select p.profile_id, 'punctual', s.punctual_reward from public.event_punctual p
        where p.event_id = p_event_id and not p.late and p.profile_id = any (v_present) and e.date >= s.missions_start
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
