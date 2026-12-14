-- Racha dos classificados: quem não paga no prazo sai sozinho e a reserva entra.
--
-- Prazo de cada pessoa: o prazo do racha ou 24h depois de entrar na lista (o que
-- for mais tarde), nunca depois das 19h da véspera. A retirada roda até as 20h da
-- véspera; depois das 16h da véspera ninguém novo é chamado.
alter table public.attendance add column if not exists unpaid_removed_at timestamptz;

create or replace function public.invite_payment_due(p_deadline timestamptz, p_confirmed_at timestamptz, p_date date)
returns timestamptz language sql stable set search_path to 'public' as $$
  select least(
    greatest(p_deadline, p_confirmed_at + interval '24 hours'),
    (p_date - 1 + time '19:00') at time zone 'America/Fortaleza'
  );
$$;

create or replace function public.sweep_invite_payments()
returns integer language plpgsql security definer set search_path to 'public' as $$
declare
  v_event public.events%rowtype;
  v_cutoff timestamptz;
  v_capacity integer;
  v_setter_capacity integer;
  v_total integer;
  v_setters integer;
  v_next uuid;
  v_person record;
  v_removed integer := 0;
begin
  for v_event in
    select * from public.events e
    where e.invite_only and e.status = 'open' and e.payment_deadline is not null and now() >= e.payment_deadline
      and now() < (e.date - 1 + time '20:00') at time zone 'America/Fortaleza'
    for update
  loop
    v_cutoff := (v_event.date - 1 + time '20:00') at time zone 'America/Fortaleza';

    for v_person in
      select a.profile_id from public.attendance a
      where a.event_id = v_event.id and a.status = 'confirmed'
        and public.invite_payment_due(v_event.payment_deadline, a.confirmed_at, v_event.date) <= now()
        and not exists (select 1 from public.payments y where y.event_id = a.event_id and y.profile_id = a.profile_id and y.paid)
        -- Cobrança Pix recente ainda pode cair: espera antes de tirar.
        and not exists (
          select 1 from public.event_payment_intents i
          where i.event_id = a.event_id and i.profile_id = a.profile_id and i.status in ('pending', 'expired')
            and i.created_at > now() - interval '35 minutes'
        )
    loop
      update public.attendance set status = 'declined', cancelled_at = now(), unpaid_removed_at = now()
      where event_id = v_event.id and profile_id = v_person.profile_id;
      delete from public.event_locked_players where event_id = v_event.id and profile_id = v_person.profile_id;
      -- Um Pix antigo pago depois não devolve a vaga: vai para o atendimento.
      update public.event_payment_intents set status = 'void', updated_at = now()
      where event_id = v_event.id and profile_id = v_person.profile_id and status in ('pending', 'expired');
      v_removed := v_removed + 1;
    end loop;

    continue when now() >= v_cutoff - interval '4 hours';

    v_capacity := coalesce(v_event.max_players, v_event.num_teams * v_event.team_size);
    v_setter_capacity := greatest(1, floor(v_capacity / 6.0)::integer);

    loop
      select count(*), count(*) filter (where a.uses_setter_spot) into v_total, v_setters
      from public.attendance a where a.event_id = v_event.id and a.status = 'confirmed';
      exit when v_total >= v_capacity;

      v_next := null;
      -- Primeiro a vaga de levantador, só com levantador da reserva.
      if v_setters < v_setter_capacity then
        select a.profile_id into v_next
        from public.attendance a join public.profiles p on p.id = a.profile_id
        where a.event_id = v_event.id and a.status = 'interested' and p.status = 'approved'
          and coalesce((select o.is_setter from public.event_setter_overrides o where o.event_id = a.event_id and o.profile_id = a.profile_id), p.is_setter, false)
        order by a.confirmed_at limit 1;
      end if;

      if v_next is not null then
        update public.attendance set status = 'confirmed', confirmed_at = now(), cancelled_at = null, uses_setter_spot = true
        where event_id = v_event.id and profile_id = v_next;
      else
        -- Vaga de linha, na ordem da reserva.
        exit when v_total - v_setters >= v_capacity - v_setter_capacity;
        select a.profile_id into v_next
        from public.attendance a join public.profiles p on p.id = a.profile_id
        where a.event_id = v_event.id and a.status = 'interested' and p.status = 'approved'
        order by a.confirmed_at limit 1;
        exit when v_next is null;
        update public.attendance set status = 'confirmed', confirmed_at = now(), cancelled_at = null, uses_setter_spot = false
        where event_id = v_event.id and profile_id = v_next;
      end if;

      insert into public.event_locked_players (event_id, profile_id, locked_by, note, batch)
      values (v_event.id, v_next, v_event.created_by, 'Chamado(a) da reserva', 1)
      on conflict (event_id, profile_id) do nothing;
      update public.spot_offers set status = 'accepted', resolved_at = now()
      where event_id = v_event.id and profile_id = v_next and status = 'pending';
    end loop;

    if (select count(*) from public.attendance a where a.event_id = v_event.id and a.status = 'confirmed') >= v_capacity then
      update public.spot_offers set status = 'expired', resolved_at = now()
      where event_id = v_event.id and status = 'pending';
    end if;
  end loop;
  return v_removed;
end;
$$;
revoke all on function public.sweep_invite_payments() from public, anon, authenticated;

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
  )
  select c.id as event_id, c.kind
  from candidates c
  where not exists (
    select 1 from public.notification_dispatches d where d.event_id = c.id and d.kind = c.kind
  );
$function$;

select cron.unschedule(jobid) from cron.job where jobname = 'sweep-invite-payments';
select cron.schedule('sweep-invite-payments', '*/5 * * * *', 'select public.sweep_invite_payments();');
