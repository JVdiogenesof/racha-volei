-- Racha fechado para os classificados do ranking (pré-torneio).
-- Só entra quem a organização colocou na lista (confirmados) ou na reserva
-- (interessados). Mudança aditiva: rachas existentes ficam como estão.
alter table public.events add column if not exists invite_only boolean not null default false;
alter table public.events add column if not exists payment_deadline timestamptz;

comment on column public.events.invite_only is 'Racha só para quem a organização colocou na lista ou na reserva.';
comment on column public.events.payment_deadline is 'Prazo de pagamento mostrado a quem está na lista.';

create or replace function public.enforce_invite_only_attendance()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.status not in ('interested', 'confirmed') or auth.uid() is null or public.is_organizer() then
    return new;
  end if;
  if not exists (select 1 from public.events e where e.id = new.event_id and e.invite_only) then
    return new;
  end if;
  -- Quem já está na lista ou na reserva segue normalmente (o upsert também passa por aqui).
  if exists (
    select 1 from public.attendance a
    where a.event_id = new.event_id and a.profile_id = new.profile_id and a.status in ('interested', 'confirmed')
  ) then
    return new;
  end if;
  raise exception 'Este racha é só para os classificados do ranking e a reserva.';
end;
$$;
drop trigger if exists attendance_invite_only on public.attendance;
create trigger attendance_invite_only before insert or update of status on public.attendance
  for each row execute function public.enforce_invite_only_attendance();
revoke all on function public.enforce_invite_only_attendance() from public, anon, authenticated;

create or replace function public.enforce_invite_only_payment()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if not exists (select 1 from public.events e where e.id = new.event_id and e.invite_only) then
    return new;
  end if;
  if exists (
    select 1 from public.attendance a
    where a.event_id = new.event_id and a.profile_id = new.profile_id and a.status = 'confirmed'
  ) or exists (
    select 1 from public.spot_offers s
    where s.event_id = new.event_id and s.profile_id = new.profile_id and s.status = 'pending' and s.expires_at > now()
  ) then
    return new;
  end if;
  raise exception 'Você está na reserva: o Pix libera quando chegar a sua vez.';
end;
$$;
drop trigger if exists payment_intent_invite_only on public.event_payment_intents;
create trigger payment_intent_invite_only before insert on public.event_payment_intents
  for each row execute function public.enforce_invite_only_payment();
revoke all on function public.enforce_invite_only_payment() from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.advance_spot_offer(p_event_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_event public.events%rowtype;
  v_capacity integer;
  v_public_capacity integer;
  v_confirmed integer;
  v_pending public.spot_offers%rowtype;
  v_next_profile_id uuid;
  v_setter_capacity integer;
  v_u record;
  v_regular_open boolean;
  v_member_setter_open boolean;
  v_newcomer_setter_open boolean;
  v_newcomer_open boolean;
  v_has_newcomer_spots boolean;
  v_lote_active boolean;
begin
  select * into v_event from public.events where id = p_event_id for update;
  if not found or v_event.status in ('finished', 'cancelled') then
    return null;
  end if;

  select * into v_pending from public.spot_offers s
    where s.event_id = p_event_id and s.status = 'pending'
      and (
        s.expires_at <= now()
        or not exists (
          select 1 from public.attendance a
          where a.event_id = p_event_id and a.profile_id = s.profile_id and a.status = 'interested'
        )
      )
    for update;
  if found then
    update public.spot_offers set status = 'expired', resolved_at = now() where id = v_pending.id;
    update public.attendance set status = 'declined', cancelled_at = now()
      where event_id = p_event_id and profile_id = v_pending.profile_id and status = 'interested';
  end if;

  if exists (
    select 1 from public.spot_offers
    where event_id = p_event_id and status = 'pending' and expires_at > now()
  ) then
    return null;
  end if;

  if v_event.status in ('teams_generated', 'in_progress') then
    return null;
  end if;

  v_capacity := coalesce(v_event.max_players, v_event.num_teams * v_event.team_size);
  v_public_capacity := public.event_public_capacity(v_event);
  select * into v_u from public.event_slot_usage(p_event_id, null, null, false);
  v_confirmed := v_u.total;
  v_setter_capacity := greatest(1, floor(v_capacity / 6.0)::integer);

  v_lote_active := v_public_capacity < v_capacity;
  if v_lote_active then
    v_public_capacity := v_public_capacity - greatest(0, least(3, v_setter_capacity) - v_u.setters);
  end if;

  -- Racha fechado para classificados: a reserva é chamada mesmo com mais de uma vaga aberta.
  if v_public_capacity - v_confirmed < 1
     or (v_public_capacity - v_confirmed > 1 and not v_event.invite_only) then
    return null;
  end if;

  v_has_newcomer_spots := v_event.newcomer_reserved_spots > 0;
  v_regular_open := public.event_slot_fits(v_event, false, false, v_u.member_setters, v_u.newcomer_setters, v_u.newcomer_regulars, v_u.regulars);
  v_member_setter_open := public.event_slot_fits(v_event, true, false, v_u.member_setters, v_u.newcomer_setters, v_u.newcomer_regulars, v_u.regulars);
  v_newcomer_setter_open := v_has_newcomer_spots and public.event_slot_fits(v_event, true, true, v_u.member_setters, v_u.newcomer_setters, v_u.newcomer_regulars, v_u.regulars);
  v_newcomer_open := v_has_newcomer_spots and public.event_slot_fits(v_event, false, true, v_u.member_setters, v_u.newcomer_setters, v_u.newcomer_regulars, v_u.regulars);

  select a.profile_id into v_next_profile_id
    from public.attendance a
    join public.profiles p on p.id = a.profile_id
    cross join lateral (
      select coalesce((select o.is_setter from public.event_setter_overrides o where o.event_id = p_event_id and o.profile_id = a.profile_id), p.is_setter, false) as is_setter,
             (p.status = 'guest' and p.guest_for_event_id = p_event_id) as is_newcomer
    ) x
    where a.event_id = p_event_id and a.status = 'interested'
      and (p.status = 'approved' or x.is_newcomer)
      and not exists (select 1 from public.spot_offers so where so.event_id = p_event_id and so.profile_id = a.profile_id)
      and (
        (x.is_newcomer and v_has_newcomer_spots and (v_newcomer_open or (x.is_setter and v_newcomer_setter_open)))
        or (not (x.is_newcomer and v_has_newcomer_spots) and (v_regular_open or (x.is_setter and v_member_setter_open)))
      )
    order by a.confirmed_at asc
    limit 1;

  if v_next_profile_id is null then
    return null;
  end if;

  insert into public.spot_offers (event_id, profile_id, status, offered_at, expires_at)
  values (p_event_id, v_next_profile_id, 'pending', now(), now() + interval '1 hour');

  return v_next_profile_id;
end;
$function$;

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
  )
  select c.id as event_id, c.kind
  from candidates c
  where not exists (
    select 1 from public.notification_dispatches d where d.event_id = c.id and d.kind = c.kind
  );
$function$;
