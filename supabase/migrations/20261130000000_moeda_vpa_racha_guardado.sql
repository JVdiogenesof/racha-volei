-- Racha grátis guardado: a pessoa resgata quando quiser e usa quando a lista abrir.
-- Guardado = lançamento free_racha sem racha, não desfeito e não perdido. Saindo no
-- prazo (ou racha cancelado), ele volta a ficar guardado.

create or replace function public.coin_sync_event(p_event_id uuid)
 returns void language plpgsql security definer set search_path to 'public'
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

  if v_earns and (e.is_mini_torneio or e.is_pre_torneio) then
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

  with desired as (
    select d.profile_id, d.kind, d.amount from (
      select u as profile_id, 'presence'::text as kind, s.presence as amount from unnest(v_present) u
        -- O racha grátis não rende moedas de presença.
        where not exists (select 1 from public.payments p where p.event_id = p_event_id and p.profile_id = u and p.paid and p.payment_source = 'coin')
      union all
      select distinct u, 'champion', s.champion from unnest(v_champions) u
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

create or replace function public.coin_on_event_change()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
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
  if (old.status, old.mvp_profile_id, old.mvp_profile_id_2, old.is_mini_torneio, old.is_pre_torneio, old.date)
     is distinct from (new.status, new.mvp_profile_id, new.mvp_profile_id_2, new.is_mini_torneio, new.is_pre_torneio, new.date) then
    perform public.coin_try_sync(new.id);
  end if;
  return new;
end;
$function$;

create or replace function public.coin_on_attendance_change()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_event public.events%rowtype;
  v_profile uuid := case when tg_op = 'DELETE' then old.profile_id else new.profile_id end;
  v_event_id uuid := case when tg_op = 'DELETE' then old.event_id else new.event_id end;
  v_entry uuid;
  v_forfeit boolean;
begin
  begin
    select * into v_event from public.events where id = v_event_id;
    if v_event.id is null then return null; end if;
    if tg_op <> 'INSERT' and old.status = 'confirmed' and (tg_op = 'DELETE' or new.status <> 'confirmed') then
      select id into v_entry from public.coin_entries
      where profile_id = v_profile and event_id = v_event_id and kind = 'free_racha' and voided_at is null and not locked;
      if v_entry is not null then
        -- Perde: faltou (racha já encerrado) ou desistiu por conta própria depois do prazo.
        v_forfeit := v_event.status in ('finished', 'in_progress')
          or (auth.uid() = v_profile and now() >= public.event_cancellation_deadline(v_event.date) and v_event.status <> 'cancelled');
        if v_forfeit then
          if v_event.status not in ('finished', 'in_progress') then
            update public.coin_entries set locked = true, note = 'Desistência fora do prazo: moedas não voltam' where id = v_entry;
            update public.payments set paid = false, paid_at = null, amount = null, payment_source = 'cash'
            where event_id = v_event_id and profile_id = v_profile and payment_source = 'coin';
          end if;
        else
          update public.coin_entries set event_id = null, note = 'Saiu da lista no prazo: voltou a ficar guardado' where id = v_entry;
          update public.payments set paid = false, paid_at = null, amount = null, payment_source = 'cash'
          where event_id = v_event_id and profile_id = v_profile and payment_source = 'coin';
        end if;
      end if;
    end if;
    if v_event.status = 'finished' then perform public.coin_try_sync(v_event_id); end if;
  exception when others then
    raise warning 'moeda vpa: falha no gatilho da lista: %', sqlerrm;
  end;
  return null;
end;
$function$;

create or replace function public.coin_on_payment_change()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
begin
  begin
    if old.payment_source = 'coin' and old.paid
       and (tg_op = 'DELETE' or not new.paid or new.payment_source <> 'coin') then
      update public.coin_entries set event_id = null, note = 'Pagamento alterado: voltou a ficar guardado'
      where profile_id = old.profile_id and event_id = old.event_id and kind = 'free_racha' and voided_at is null and not locked;
    end if;
  exception when others then
    raise warning 'moeda vpa: falha no gatilho de pagamento: %', sqlerrm;
  end;
  return null;
end;
$function$;

create or replace function public.redeem_free_racha(p_event_id uuid)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_profile uuid := auth.uid();
  s public.coin_settings%rowtype;
  e public.events%rowtype;
  v_status public.attendance_status;
  v_intent public.event_payment_intents%rowtype;
  v_reservation record;
  v_payment uuid;
  v_voucher uuid;
begin
  if v_profile is null then raise exception 'Entre na sua conta.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('coin:' || v_profile::text, 0));
  select * into s from public.coin_settings;
  if not exists (select 1 from public.profiles where id = v_profile and status = 'approved') then
    raise exception 'As moedas são só para membros aprovados.';
  end if;
  select * into e from public.events where id = p_event_id for update;
  if not found or e.status in ('finished', 'cancelled', 'in_progress') then raise exception 'Esse racha não aceita mais resgate.'; end if;
  if not coalesce(e.pix_payment_enabled, false) or coalesce(e.price_per_player, 0) <= 0 or e.community <> 'court' then
    raise exception 'Esse racha não aceita resgate com moedas.';
  end if;
  if not (coalesce(e.official_list_open, false) or (e.registration_opens_at is not null and e.registration_opens_at <= now())) then
    raise exception 'As inscrições desse racha ainda não abriram.';
  end if;
  if exists (select 1 from public.payment_exempt_profiles where profile_id = v_profile) then
    raise exception 'Você já é isento de pagamento.';
  end if;
  if exists (select 1 from public.payments where event_id = p_event_id and profile_id = v_profile and paid)
     and exists (select 1 from public.attendance where event_id = p_event_id and profile_id = v_profile and status = 'confirmed') then
    raise exception 'Sua vaga nesse racha já está paga.';
  end if;
  if exists (select 1 from public.coin_entries where profile_id = v_profile and event_id = p_event_id and kind = 'free_racha' and voided_at is null) then
    raise exception 'Você já usou o racha grátis nesse racha.';
  end if;
  -- Um Pix aberto ainda pode ser pago: espera vencer para não cobrar duas vezes.
  if exists (select 1 from public.event_payment_intents where event_id = p_event_id and profile_id = v_profile
             and status = 'pending' and reservation_expires_at > now()) then
    raise exception 'Você tem um Pix em aberto para esse racha. Espere ele vencer (até 5 minutos) e tente de novo.';
  end if;
  select id into v_voucher from public.coin_entries
  where profile_id = v_profile and kind = 'free_racha' and event_id is null and voided_at is null and not locked
  order by created_at limit 1 for update;
  if v_voucher is null and public.coin_balance(v_profile) < s.free_racha_cost then
    raise exception 'Você precisa de % moedas VPA para o racha grátis.', s.free_racha_cost;
  end if;

  select status into v_status from public.attendance where event_id = p_event_id and profile_id = v_profile;
  if v_status is null then
    insert into public.attendance (event_id, profile_id, status, confirmed_at) values (p_event_id, v_profile, 'interested', now());
  elsif v_status not in ('interested', 'confirmed') then
    update public.attendance set status = 'interested', confirmed_at = now(), cancelled_at = null
    where event_id = p_event_id and profile_id = v_profile;
  end if;

  select * into v_reservation from public.begin_event_payment_reservation(p_event_id);
  select * into v_intent from public.event_payment_intents where id = v_reservation.payment_intent_id;
  if v_intent.status <> 'pending' or v_intent.provider_order_id is not null then
    raise exception 'Há uma cobrança em andamento para esse racha. Tente de novo em alguns minutos.';
  end if;

  update public.attendance
  set status = 'confirmed', confirmed_at = now(), cancelled_at = null,
      uses_newcomer_spot = v_intent.uses_newcomer_spot, uses_setter_spot = v_intent.uses_setter_spot
  where event_id = p_event_id and profile_id = v_profile;

  insert into public.payments (event_id, profile_id, paid, paid_at, marked_by, amount, payment_source, balance_entry_id)
  values (p_event_id, v_profile, true, now(), v_profile, 0, 'coin', null)
  on conflict (event_id, profile_id) do update set
    paid = true, paid_at = now(), marked_by = v_profile, amount = 0, payment_source = 'coin', balance_entry_id = null
  returning id into v_payment;

  delete from public.event_payment_intents where id = v_intent.id;

  if v_voucher is null then
    insert into public.coin_entries (profile_id, kind, amount, event_id, created_by)
    values (v_profile, 'free_racha', -s.free_racha_cost, p_event_id, v_profile);
  else
    update public.coin_entries set event_id = p_event_id, note = null where id = v_voucher;
  end if;

  update public.spot_offers set status = 'accepted', resolved_at = now()
  where event_id = p_event_id and profile_id = v_profile and status = 'pending';
end;
$function$;

/** Resgata um racha grátis e guarda para usar quando a lista abrir. */
create or replace function public.buy_free_racha()
 returns void language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_profile uuid := auth.uid();
  s public.coin_settings%rowtype;
begin
  if v_profile is null then raise exception 'Entre na sua conta.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('coin:' || v_profile::text, 0));
  select * into s from public.coin_settings;
  if not exists (select 1 from public.profiles where id = v_profile and status = 'approved') then
    raise exception 'As moedas são só para membros aprovados.';
  end if;
  if public.coin_balance(v_profile) < s.free_racha_cost then
    raise exception 'Você precisa de % moedas VPA para o racha grátis.', s.free_racha_cost;
  end if;
  insert into public.coin_entries (profile_id, kind, amount, created_by)
  values (v_profile, 'free_racha', -s.free_racha_cost, v_profile);
end;
$function$;
revoke all on function public.buy_free_racha() from public, anon;
grant execute on function public.buy_free_racha() to authenticated;

/** Desfaz um racha grátis ainda não usado e devolve as moedas. */
create or replace function public.return_free_racha()
 returns void language plpgsql security definer set search_path to 'public'
as $function$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('coin:' || auth.uid()::text, 0));
  update public.coin_entries set voided_at = now(), void_reason = 'Desfeito antes de usar: moedas devolvidas'
  where id = (
    select id from public.coin_entries
    where profile_id = auth.uid() and kind = 'free_racha' and event_id is null and voided_at is null and not locked
    order by created_at desc limit 1
  );
  if not found then raise exception 'Você não tem racha grátis guardado.'; end if;
end;
$function$;
revoke all on function public.return_free_racha() from public, anon;
grant execute on function public.return_free_racha() to authenticated;

revoke all on function public.coin_balance(uuid) from public, anon;
grant execute on function public.coin_balance(uuid) to authenticated;
