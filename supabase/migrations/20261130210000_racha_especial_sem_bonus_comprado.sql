-- Racha especial não aceita o bônus comprado com moedas: o 1º e o 2º lugar já
-- ganham o bônus do próprio racha.

create or replace function public.activate_rank_boost()
returns void
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_profile uuid := auth.uid();
  s public.coin_settings%rowtype;
  e public.events%rowtype;
  v_used integer;
begin
  if v_profile is null then raise exception 'Entre na sua conta.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('coin:' || v_profile::text, 0));
  select * into s from public.coin_settings;
  if not exists (select 1 from public.profiles where id = v_profile and status = 'approved') then
    raise exception 'As moedas são só para membros aprovados.';
  end if;
  select * into e from public.coin_next_ranking_event();
  if e.id is null then raise exception 'Não há próximo racha para ativar o bônus agora.'; end if;
  if e.special_rank_bonus then
    raise exception 'O próximo racha é especial: o 1º e o 2º já ganham o bônus, então não dá para ativar o bônus das moedas nele.';
  end if;
  if exists (select 1 from public.coin_entries where profile_id = v_profile and event_id = e.id and kind = 'rank_boost' and voided_at is null) then
    raise exception 'O bônus já está ativado para esse racha.';
  end if;
  select count(*) into v_used from public.coin_entries c join public.events x on x.id = c.event_id
  where c.profile_id = v_profile and c.kind = 'rank_boost' and c.voided_at is null
    and date_trunc('month', x.date) = date_trunc('month', e.date);
  if v_used >= s.boost_monthly_limit then
    raise exception 'Você já usou os % bônus deste mês.', s.boost_monthly_limit;
  end if;
  if public.coin_balance(v_profile) < s.boost_cost then
    raise exception 'Você precisa de % moedas VPA para o bônus.', s.boost_cost;
  end if;
  insert into public.coin_entries (profile_id, kind, amount, event_id, created_by)
  values (v_profile, 'rank_boost', -s.boost_cost, e.id, v_profile);
end;
$function$;

-- Se o racha virar especial antes de terminar, quem já tinha ativado recebe as
-- moedas de volta. Nunca impede a edição do racha.
create or replace function public.coin_refund_boost_on_special()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
begin
  begin
    update public.coin_entries
    set voided_at = now(), void_reason = 'O racha virou especial: moedas devolvidas'
    where event_id = new.id and kind = 'rank_boost' and voided_at is null;
  exception when others then
    raise warning 'coin_refund_boost_on_special: %', sqlerrm;
  end;
  return new;
end;
$function$;

revoke all on function public.coin_refund_boost_on_special() from public, anon, authenticated;

drop trigger if exists coin_refund_boost_on_special on public.events;
create trigger coin_refund_boost_on_special
  after update of special_rank_bonus on public.events
  for each row
  when (new.special_rank_bonus and not old.special_rank_bonus and new.status <> 'finished')
  execute function public.coin_refund_boost_on_special();
