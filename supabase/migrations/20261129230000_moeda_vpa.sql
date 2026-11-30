-- Moeda VPA: extrato, ganhos automáticos, racha grátis e bônus de ranking.
-- O app só LÊ o extrato; tudo que cria, gasta ou devolve moeda passa por
-- funções e gatilhos daqui. Os gatilhos nunca podem travar o racha: se a conta
-- das moedas falhar, só registram um aviso.

create table if not exists public.coin_settings (
  id boolean primary key default true check (id),
  -- Só rachas a partir desta data rendem moedas (nada retroativo).
  starts_on date not null,
  presence integer not null default 5,
  champion integer not null default 10,
  mvp integer not null default 5,
  survey integer not null default 10,
  free_racha_cost integer not null default 100,
  boost_cost integer not null default 50,
  boost_percent integer not null default 5,
  boost_monthly_limit integer not null default 2
);
insert into public.coin_settings (id, starts_on) values (true, date '2026-11-29') on conflict (id) do nothing;

create table if not exists public.coin_entries (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('presence', 'champion', 'mvp', 'survey', 'copa_champion', 'adjust', 'free_racha', 'rank_boost')),
  amount integer not null check (amount <> 0),
  event_id uuid references public.events(id) on delete set null,
  cup_id uuid references public.cups(id) on delete set null,
  note text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  -- Lançamento desfeito (resultado corrigido ou moedas devolvidas): não conta no saldo.
  voided_at timestamptz,
  void_reason text,
  -- Racha grátis perdido (desistência fora do prazo): não volta mais.
  locked boolean not null default false
);

create index if not exists coin_entries_profile_idx on public.coin_entries (profile_id, created_at desc);
create index if not exists coin_entries_event_idx on public.coin_entries (event_id) where event_id is not null;
create unique index if not exists coin_entries_event_once on public.coin_entries (profile_id, kind, event_id)
  where voided_at is null and not locked and kind in ('presence', 'champion', 'mvp', 'free_racha', 'rank_boost');
create unique index if not exists coin_entries_survey_once on public.coin_entries (profile_id) where kind = 'survey';
create unique index if not exists coin_entries_copa_once on public.coin_entries (profile_id, cup_id) where kind = 'copa_champion';

alter table public.coin_settings enable row level security;
alter table public.coin_entries enable row level security;
revoke all on public.coin_settings from anon, authenticated;
revoke all on public.coin_entries from anon, authenticated;
grant select on public.coin_settings to authenticated;
grant select on public.coin_entries to authenticated;

drop policy if exists coin_settings_select on public.coin_settings;
create policy coin_settings_select on public.coin_settings for select to authenticated using (true);
drop policy if exists coin_entries_select on public.coin_entries;
create policy coin_entries_select on public.coin_entries for select to authenticated
  using (profile_id = (select auth.uid()) or (select public.is_organizer()));

-- Pagamento com moedas é uma forma de pagamento própria, sem entrada no caixa.
alter table public.payments drop constraint if exists payments_payment_source_check;
alter table public.payments add constraint payments_payment_source_check
  check (payment_source = any (array['cash', 'balance', 'pix', 'exempt', 'coin']));

create or replace function public.coin_balance(p_profile_id uuid)
 returns integer language sql stable security invoker set search_path to 'public'
as $$ select coalesce(sum(amount), 0)::integer from public.coin_entries where profile_id = p_profile_id and voided_at is null $$;

-- ───────── Ganhos e devoluções de um racha (pode rodar quantas vezes for) ─────────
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
    update public.coin_entries c set voided_at = now(), void_reason = 'Racha cancelado: moedas devolvidas'
    where c.event_id = p_event_id and c.kind = 'free_racha' and c.voided_at is null;
    update public.payments set paid = false, paid_at = null, amount = null, payment_source = 'cash'
    where event_id = p_event_id and payment_source = 'coin';
  end if;
end;
$function$;
revoke all on function public.coin_sync_event(uuid) from public, anon, authenticated;

create or replace function public.coin_try_sync(p_event_id uuid)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
begin
  perform public.coin_sync_event(p_event_id);
exception when others then
  raise warning 'moeda vpa: falha ao recalcular o racha %: %', p_event_id, sqlerrm;
end;
$function$;
revoke all on function public.coin_try_sync(uuid) from public, anon, authenticated;

create or replace function public.coin_on_event_change()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
begin
  if tg_op = 'DELETE' then
    begin
      update public.coin_entries set voided_at = now(), void_reason = 'Racha apagado'
      where event_id = old.id and voided_at is null;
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

drop trigger if exists coin_event_update on public.events;
create trigger coin_event_update after update on public.events for each row execute function public.coin_on_event_change();
drop trigger if exists coin_event_delete on public.events;
create trigger coin_event_delete before delete on public.events for each row execute function public.coin_on_event_change();

-- Resultados e escalações: só recalcula racha já encerrado.
create or replace function public.coin_on_result_change()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_row jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  v_event uuid;
begin
  begin
    if tg_table_name = 'team_members' then
      select g.event_id into v_event from public.teams t join public.team_generations g on g.id = t.generation_id
      where t.id = (v_row ->> 'team_id')::uuid;
    else
      v_event := (v_row ->> 'event_id')::uuid;
    end if;
    if v_event is not null and exists (select 1 from public.events where id = v_event and status = 'finished') then
      perform public.coin_try_sync(v_event);
    end if;
  exception when others then
    raise warning 'moeda vpa: falha no gatilho de resultado: %', sqlerrm;
  end;
  return null;
end;
$function$;

drop trigger if exists coin_tournament_matches on public.tournament_matches;
create trigger coin_tournament_matches after insert or update or delete on public.tournament_matches for each row execute function public.coin_on_result_change();
drop trigger if exists coin_match_wins on public.match_wins;
create trigger coin_match_wins after insert or update or delete on public.match_wins for each row execute function public.coin_on_result_change();
drop trigger if exists coin_team_members on public.team_members;
create trigger coin_team_members after insert or update or delete on public.team_members for each row execute function public.coin_on_result_change();

-- Quem usou racha grátis e saiu da lista: devolve ou perde.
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
          update public.coin_entries set voided_at = now(), void_reason = 'Saiu da lista no prazo: moedas devolvidas' where id = v_entry;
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

drop trigger if exists coin_attendance on public.attendance;
create trigger coin_attendance after insert or update or delete on public.attendance for each row execute function public.coin_on_attendance_change();

-- Se o pagamento deixou de ser em moedas (organizador desmarcou, ou a pessoa pagou de outro jeito), devolve.
create or replace function public.coin_on_payment_change()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
begin
  begin
    if old.payment_source = 'coin' and old.paid
       and (tg_op = 'DELETE' or not new.paid or new.payment_source <> 'coin') then
      update public.coin_entries set voided_at = now(), void_reason = 'Pagamento alterado: moedas devolvidas'
      where profile_id = old.profile_id and event_id = old.event_id and kind = 'free_racha' and voided_at is null and not locked;
    end if;
  exception when others then
    raise warning 'moeda vpa: falha no gatilho de pagamento: %', sqlerrm;
  end;
  return null;
end;
$function$;

drop trigger if exists coin_payments on public.payments;
create trigger coin_payments after update or delete on public.payments for each row execute function public.coin_on_payment_change();

-- Pesquisa dos times: vale uma vez, e só com a pesquisa liberada para todos.
create or replace function public.coin_award_survey()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
begin
  begin
    insert into public.coin_entries (profile_id, kind, amount)
    select r.profile_id, 'survey', c.survey
    from public.team_survey_responses r
    join public.profiles p on p.id = r.profile_id and p.status = 'approved'
    cross join public.coin_settings c
    cross join public.team_survey_settings t
    where r.completed_at is not null and not t.test_only and c.survey > 0
    on conflict (profile_id) where kind = 'survey' do nothing;
  exception when others then
    raise warning 'moeda vpa: falha ao creditar pesquisa: %', sqlerrm;
  end;
  return null;
end;
$function$;

drop trigger if exists coin_survey_response on public.team_survey_responses;
create trigger coin_survey_response after update of completed_at on public.team_survey_responses for each statement execute function public.coin_award_survey();
drop trigger if exists coin_survey_release on public.team_survey_settings;
create trigger coin_survey_release after update of test_only on public.team_survey_settings for each statement execute function public.coin_award_survey();

-- ───────── Resgates ─────────

/** Racha grátis: passa pelas MESMAS regras de vaga, lote e fila do Pix. */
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
  if public.coin_balance(v_profile) < s.free_racha_cost then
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

  insert into public.coin_entries (profile_id, kind, amount, event_id, created_by)
  values (v_profile, 'free_racha', -s.free_racha_cost, p_event_id, v_profile);

  update public.spot_offers set status = 'accepted', resolved_at = now()
  where event_id = p_event_id and profile_id = v_profile and status = 'pending';
end;
$function$;
revoke all on function public.redeem_free_racha(uuid) from public, anon;
grant execute on function public.redeem_free_racha(uuid) to authenticated;

/** O próximo racha que vale para o ranking e ainda não começou. */
create or replace function public.coin_next_ranking_event()
 returns public.events language sql stable security definer set search_path to 'public'
as $$
  select e.* from public.events e
  where e.community = 'court' and e.counts_for_ranking and e.status in ('open', 'teams_generated')
    and (e.date + coalesce(e.time, time '00:00')) at time zone 'America/Fortaleza' > now()
  order by e.date, e.time limit 1
$$;
revoke all on function public.coin_next_ranking_event() from public, anon;
grant execute on function public.coin_next_ranking_event() to authenticated;

create or replace function public.activate_rank_boost()
 returns void language plpgsql security definer set search_path to 'public'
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
revoke all on function public.activate_rank_boost() from public, anon;
grant execute on function public.activate_rank_boost() to authenticated;

/** Desistir do bônus: só antes de o racha começar. */
create or replace function public.cancel_rank_boost(p_event_id uuid)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('coin:' || auth.uid()::text, 0));
  update public.coin_entries c set voided_at = now(), void_reason = 'Bônus cancelado antes do racha'
  from public.events e
  where c.event_id = p_event_id and e.id = c.event_id and c.profile_id = auth.uid() and c.kind = 'rank_boost' and c.voided_at is null
    and e.status in ('open', 'teams_generated')
    and (e.date + coalesce(e.time, time '00:00')) at time zone 'America/Fortaleza' > now();
  if not found then raise exception 'Não dá mais para cancelar esse bônus.'; end if;
end;
$function$;
revoke all on function public.cancel_rank_boost(uuid) from public, anon;
grant execute on function public.cancel_rank_boost(uuid) to authenticated;

/** Quem está com o bônus valendo agora: jogou o último racha do ranking com ele ativado. */
create or replace function public.active_rank_boosts()
 returns table(profile_id uuid, percent integer) language sql stable security definer set search_path to 'public'
as $$
  select c.profile_id, s.boost_percent
  from public.coin_entries c cross join public.coin_settings s
  where c.kind = 'rank_boost' and c.voided_at is null
    and c.event_id = (
      select e.id from public.events e
      where e.community = 'court' and e.counts_for_ranking and e.status = 'finished'
      order by e.date desc, e.time desc limit 1
    )
$$;
revoke all on function public.active_rank_boosts() from public, anon;
grant execute on function public.active_rank_boosts() to authenticated;

/** Correção manual pela administração, sempre com motivo. */
create or replace function public.adjust_coins(p_profile_id uuid, p_amount integer, p_reason text)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
begin
  if not public.is_full_organizer() then raise exception 'Só a administração pode ajustar moedas.'; end if;
  if p_amount = 0 or abs(p_amount) > 1000 then raise exception 'Informe uma quantidade entre -1000 e 1000, diferente de zero.'; end if;
  if char_length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Escreva o motivo do ajuste.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('coin:' || p_profile_id::text, 0));
  if public.coin_balance(p_profile_id) + p_amount < 0 then raise exception 'O saldo ficaria negativo.'; end if;
  insert into public.coin_entries (profile_id, kind, amount, note, created_by)
  values (p_profile_id, 'adjust', p_amount, trim(p_reason), auth.uid());
end;
$function$;
revoke all on function public.adjust_coins(uuid, integer, text) from public, anon;
grant execute on function public.adjust_coins(uuid, integer, text) to authenticated;
