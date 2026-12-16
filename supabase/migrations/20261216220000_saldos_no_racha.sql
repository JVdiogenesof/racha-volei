-- Saldo usado pela própria pessoa na lista do racha, "remover e virar saldo"
-- para quem pagou por fora, e devolução automática do saldo quando a vaga é
-- liberada dentro do prazo ou o racha é cancelado/excluído.

create or replace function public.my_player_balance()
returns numeric language sql stable security definer set search_path to 'public' as $$
  select coalesce(sum(case when entry_type = 'credit' then amount else -amount end), 0)
  from public.player_balance_entries
  where profile_id = auth.uid() and community = 'court' and reversed_at is null;
$$;

create or replace function public.pay_event_with_balance(p_event_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare
  v_profile uuid := auth.uid();
  e public.events%rowtype;
  v_status public.attendance_status;
  v_old public.payments%rowtype;
  v_intent public.event_payment_intents%rowtype;
  v_reservation record;
  v_entry uuid;
begin
  if v_profile is null then raise exception 'Entre na sua conta.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('balance:' || v_profile::text, 0));
  perform pg_advisory_xact_lock(hashtextextended(v_profile::text || ':' || p_event_id::text, 0));

  select * into e from public.events where id = p_event_id for update;
  if not found or e.status in ('finished', 'cancelled', 'in_progress') then raise exception 'Esse racha não aceita mais pagamento.'; end if;
  if e.community <> 'court' or coalesce(e.price_per_player, 0) <= 0 or not coalesce(e.pix_payment_enabled, false) then
    raise exception 'Esse racha não aceita saldo.';
  end if;
  if exists (select 1 from public.payment_exempt_profiles where profile_id = v_profile) then
    raise exception 'Você já é isento de pagamento.';
  end if;

  select status into v_status from public.attendance where event_id = p_event_id and profile_id = v_profile;
  select * into v_old from public.payments where event_id = p_event_id and profile_id = v_profile;
  if v_status = 'confirmed' and coalesce(v_old.paid, false) then raise exception 'Sua vaga nesse racha já está paga.'; end if;
  if v_status is distinct from 'confirmed'
     and not (coalesce(e.official_list_open, false) or (e.registration_opens_at is not null and e.registration_opens_at <= now()))
     and not exists (select 1 from public.spot_offers where event_id = p_event_id and profile_id = v_profile and status = 'pending' and expires_at > now()) then
    raise exception 'As inscrições desse racha ainda não abriram.';
  end if;
  -- Um Pix aberto ainda pode ser pago: espera vencer para não cobrar duas vezes.
  if exists (select 1 from public.event_payment_intents where event_id = p_event_id and profile_id = v_profile
             and status = 'pending' and reservation_expires_at > now()) then
    raise exception 'Você tem um Pix em aberto para esse racha. Espere ele vencer (até 8 minutos) e tente de novo.';
  end if;
  if public.my_player_balance() < e.price_per_player then raise exception 'Seu saldo não cobre o valor deste racha.'; end if;

  if v_status is null then
    insert into public.attendance (event_id, profile_id, status, confirmed_at) values (p_event_id, v_profile, 'interested', now());
  elsif v_status not in ('interested', 'confirmed') then
    update public.attendance set status = 'interested', confirmed_at = now(), cancelled_at = null
    where event_id = p_event_id and profile_id = v_profile;
  end if;

  -- A mesma reserva do Pix confere vaga, lote, fila e levantador.
  select * into v_reservation from public.begin_event_payment_reservation(p_event_id);
  select * into v_intent from public.event_payment_intents where id = v_reservation.payment_intent_id;
  if v_intent.status <> 'pending' or v_intent.provider_order_id is not null then
    raise exception 'Há uma cobrança em andamento para esse racha. Tente de novo em alguns minutos.';
  end if;

  update public.attendance
  set status = 'confirmed', confirmed_at = case when status = 'confirmed' then confirmed_at else now() end, cancelled_at = null,
      uses_newcomer_spot = v_intent.uses_newcomer_spot, uses_setter_spot = v_intent.uses_setter_spot
  where event_id = p_event_id and profile_id = v_profile;

  -- Pagamento antigo de quem saiu e ficou no caixa: a entrada não pode sumir
  -- quando a linha do pagamento passa a ser "saldo".
  if coalesce(v_old.paid, false) and v_old.payment_source in ('pix', 'cash') and coalesce(v_old.amount, 0) > 0 then
    insert into public.finance_transactions (community, transaction_type, category, description, amount, transaction_date, profile_id, event_id, created_by)
    values (e.community, 'income', 'event_payment', 'Pagamento anterior mantido após desistência', v_old.amount, e.date, v_profile, e.id, e.created_by);
  end if;

  insert into public.player_balance_entries (profile_id, community, entry_type, amount, category, cash_effect, description, event_id, created_by)
  values (v_profile, e.community, 'debit', e.price_per_player, 'event_payment', 'none', 'Uso de saldo no racha', p_event_id, v_profile)
  returning id into v_entry;

  insert into public.payments (event_id, profile_id, paid, paid_at, marked_by, amount, payment_source, balance_entry_id)
  values (p_event_id, v_profile, true, now(), v_profile, e.price_per_player, 'balance', v_entry)
  on conflict (event_id, profile_id) do update set
    paid = true, paid_at = now(), marked_by = v_profile, amount = excluded.amount, payment_source = 'balance', balance_entry_id = v_entry;

  delete from public.event_payment_intents where id = v_intent.id;
  update public.spot_offers set status = 'accepted', resolved_at = now()
  where event_id = p_event_id and profile_id = v_profile and status = 'pending';
end;
$$;

-- Devolve o saldo usado num racha (uma pessoa, ou todas quando p_profile é nulo).
create or replace function public.return_event_balance(p_event_id uuid, p_profile_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  update public.player_balance_entries b set reversed_at = now(), reversed_by = auth.uid()
  from public.payments p
  where p.balance_entry_id = b.id and p.event_id = p_event_id and p.paid and p.payment_source = 'balance'
    and (p_profile_id is null or p.profile_id = p_profile_id) and b.reversed_at is null;
  update public.payments set paid = false, paid_at = null, marked_by = null, amount = null, payment_source = 'cash', balance_entry_id = null
  where event_id = p_event_id and paid and payment_source = 'balance' and (p_profile_id is null or profile_id = p_profile_id);
end;
$$;

create or replace function public.balance_on_attendance_leave()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_date date;
begin
  if tg_op = 'UPDATE' and new.status = 'confirmed' then return null; end if;
  select date into v_date from public.events where id = old.event_id and status not in ('finished', 'in_progress');
  if v_date is not null and now() < public.event_cancellation_deadline(v_date) then
    perform public.return_event_balance(old.event_id, old.profile_id);
  end if;
  return null;
end;
$$;
drop trigger if exists attendance_return_balance on public.attendance;
create trigger attendance_return_balance after update of status or delete on public.attendance
for each row when (old.status = 'confirmed') execute function public.balance_on_attendance_leave();

create or replace function public.balance_on_event_off()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if old.status <> 'finished' and (tg_op = 'DELETE' and old.date >= current_date or tg_op = 'UPDATE' and new.status = 'cancelled' and old.status <> 'cancelled') then
    perform public.return_event_balance(old.id, null);
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
drop trigger if exists events_return_balance on public.events;
create trigger events_return_balance before update of status or delete on public.events
for each row execute function public.balance_on_event_off();

-- Tira da lista quem pagou por fora (ou com saldo) e guarda o valor como saldo.
create or replace function public.organizer_remove_with_balance(p_event_id uuid, p_profile_id uuid)
returns numeric language plpgsql security definer set search_path to 'public' as $$
declare
  e public.events%rowtype;
  v_pay public.payments%rowtype;
  v_amount numeric;
  v_entry uuid;
begin
  if not public.is_organizer() then raise exception 'Somente organizadores podem gerar saldo.'; end if;
  select * into e from public.events where id = p_event_id for update;
  if not found or e.status in ('finished', 'cancelled', 'in_progress') then raise exception 'Este racha não aceita mais desistências.'; end if;
  if not exists (select 1 from public.attendance where event_id = p_event_id and profile_id = p_profile_id and status = 'confirmed') then
    raise exception 'A vaga desta pessoa não está confirmada.';
  end if;
  select * into v_pay from public.payments where event_id = p_event_id and profile_id = p_profile_id for update;
  if coalesce(v_pay.paid, false) and v_pay.payment_source = 'pix' then raise exception 'Pagou pelo Pix: use o "vira saldo" do controle Pix.'; end if;
  if coalesce(v_pay.paid, false) and v_pay.payment_source in ('exempt', 'coin') then raise exception 'Essa vaga não foi paga com dinheiro, então não vira saldo.'; end if;

  if coalesce(v_pay.paid, false) and v_pay.payment_source = 'balance' then
    v_amount := v_pay.amount;
    perform public.return_event_balance(p_event_id, p_profile_id);
  else
    v_amount := coalesce(v_pay.amount, e.price_per_player);
    if coalesce(v_amount, 0) <= 0 then raise exception 'Este racha não tem valor definido.'; end if;
    -- A entrada no caixa passa do "pagamento do racha" para o "saldo".
    update public.payments set paid = false, paid_at = null, marked_by = null, amount = null, payment_source = 'cash'
    where event_id = p_event_id and profile_id = p_profile_id;
    v_entry := public.add_player_balance(p_profile_id, e.community, v_amount, 'cancellation_credit',
      'Saldo por desistência do racha de ' || to_char(e.date, 'DD/MM'), '', 'income');
    update public.player_balance_entries set event_id = p_event_id where id = v_entry;
  end if;

  update public.attendance set status = 'declined', cancelled_at = now() where event_id = p_event_id and profile_id = p_profile_id;
  delete from public.event_locked_players where event_id = p_event_id and profile_id = p_profile_id;
  perform public.advance_spot_offer(p_event_id);
  return v_amount;
end;
$$;

revoke all on function public.my_player_balance() from public, anon;
revoke all on function public.pay_event_with_balance(uuid) from public, anon;
revoke all on function public.organizer_remove_with_balance(uuid, uuid) from public, anon;
revoke all on function public.return_event_balance(uuid, uuid) from public, anon, authenticated;
revoke all on function public.balance_on_attendance_leave() from public, anon, authenticated;
revoke all on function public.balance_on_event_off() from public, anon, authenticated;
grant execute on function public.my_player_balance() to authenticated;
grant execute on function public.pay_event_with_balance(uuid) to authenticated;
grant execute on function public.organizer_remove_with_balance(uuid, uuid) to authenticated;
