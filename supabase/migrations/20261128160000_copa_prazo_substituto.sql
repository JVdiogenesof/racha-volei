-- Copa: quem entra como substituto depois do fim do prazo de confirmação
-- (desistência de última hora) ganha um prazo próprio: pode pagar até o
-- início da final. Para os demais o prazo continua sendo cups.confirm_deadline.
-- Aditiva: só troca o prazo usado no portão e na baixa do Pix.

create or replace function public.cup_confirm_closes_at(p_cup public.cups, p_profile_id uuid)
 returns timestamptz
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  select case
    when p_cup.confirm_deadline is not null
      and p_cup.final_date is not null
      and exists (
        select 1 from public.cup_qualified_players q
        where q.cup_id = p_cup.id and q.profile_id = p_profile_id and q.added_at >= p_cup.confirm_deadline
      )
    then greatest(p_cup.confirm_deadline, (p_cup.final_date + coalesce(p_cup.day_start, time '00:00')) at time zone 'America/Fortaleza')
    else p_cup.confirm_deadline
  end;
$function$;

revoke all on function public.cup_confirm_closes_at(public.cups, uuid) from public, anon, authenticated;

create or replace function public.cup_confirmation_gate(p_cup_id uuid, p_profile_id uuid)
 returns cups
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_cup public.cups%rowtype;
begin
  select * into v_cup from public.cups where id = p_cup_id for share;
  if not found then
    raise exception 'Copa não encontrada.';
  end if;
  if not exists (
    select 1 from public.cup_qualified_players where cup_id = p_cup_id and profile_id = p_profile_id
  ) then
    raise exception 'Só quem está classificado para a Copa pode confirmar presença.';
  end if;
  if v_cup.confirm_deadline is null then
    raise exception 'A confirmação de presença ainda não foi aberta.';
  end if;
  if v_cup.confirm_opens_at is not null and v_cup.confirm_opens_at > now() then
    raise exception 'A confirmação de presença abre em %.',
      to_char(v_cup.confirm_opens_at at time zone 'America/Fortaleza', 'DD/MM "às" HH24"h"MI');
  end if;
  if public.cup_confirm_closes_at(v_cup, p_profile_id) <= now() then
    raise exception 'O prazo para confirmar presença terminou.';
  end if;
  return v_cup;
end;
$function$;

create or replace function public.complete_cup_pix_payment(p_intent_id uuid, p_provider_order_id text)
 returns text
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_intent public.cup_payment_intents%rowtype;
  v_cup public.cups%rowtype;
  v_ok boolean;
begin
  select * into v_intent from public.cup_payment_intents where id = p_intent_id for update;
  if not found then raise exception 'Cobrança não encontrada.'; end if;
  if v_intent.provider_order_id is distinct from trim(p_provider_order_id) then
    raise exception 'A cobrança não corresponde ao pedido.';
  end if;
  if v_intent.status = 'paid' then return 'paid'; end if;
  if v_intent.status in ('refund_needed', 'refunded') then return 'refund_needed'; end if;

  select * into v_cup from public.cups where id = v_intent.cup_id for update;

  -- Vale se a cobrança nasceu antes do prazo da pessoa (o geral, ou o do
  -- substituto que entrou depois dele), ela segue classificada, não desistiu
  -- nesse meio tempo e ainda não tem a presença paga.
  v_ok := v_cup.confirm_deadline is not null
    and v_intent.created_at < public.cup_confirm_closes_at(v_cup, v_intent.profile_id)
    and exists (select 1 from public.cup_qualified_players where cup_id = v_intent.cup_id and profile_id = v_intent.profile_id)
    and not exists (
      select 1 from public.cup_confirmations
      where cup_id = v_intent.cup_id and profile_id = v_intent.profile_id and status = 'declined'
        and decided_at > v_intent.created_at
    )
    and not exists (
      select 1 from public.cup_confirmations
      where cup_id = v_intent.cup_id and profile_id = v_intent.profile_id and status = 'confirmed'
        and payment_source in ('pix', 'manual')
    );

  if not v_ok then
    update public.cup_payment_intents
    set status = 'refund_needed', paid_at = now(), updated_at = now()
    where id = v_intent.id;
    return 'refund_needed';
  end if;

  insert into public.cup_confirmations (cup_id, profile_id, status, payment_source, amount)
  values (v_intent.cup_id, v_intent.profile_id, 'confirmed', 'pix', v_intent.amount)
  on conflict (cup_id, profile_id) do update
    set status = 'confirmed', payment_source = 'pix', amount = excluded.amount, decided_at = now();

  update public.cup_payment_intents
  set status = 'paid', paid_at = now(), updated_at = now()
  where id = v_intent.id;
  return 'paid';
end;
$function$;
