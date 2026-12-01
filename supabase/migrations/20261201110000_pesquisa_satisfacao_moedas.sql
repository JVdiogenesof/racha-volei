-- Pesquisa de Satisfação (01/12/2026): 7 critérios (entra "Sistema de ranking")
-- e Moedas VPA para quem responde pela primeira vez. A tabela ainda está vazia,
-- então a coluna nova pode ser obrigatória.
alter table public.racha_feedback add column if not exists ranking smallint not null default 0 check (ranking between 0 and 5);
alter table public.racha_feedback alter column ranking drop default;
grant update (ranking) on public.racha_feedback to authenticated;

alter table public.coin_entries drop constraint if exists coin_entries_kind_check;
alter table public.coin_entries add constraint coin_entries_kind_check
  check (kind in ('presence', 'champion', 'mvp', 'survey', 'copa_champion', 'adjust', 'free_racha', 'rank_boost', 'store_item',
    'punctual', 'mission_month', 'mission_weekend', 'profile_complete', 'referral', 'achievement', 'satisfaction'));

-- Paga o valor da pesquisa (coin_settings.survey) uma única vez por pessoa.
create or replace function public.coin_award_satisfaction()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
begin
  begin
    insert into public.coin_entries (profile_id, kind, amount, ref)
    select new.profile_id, 'satisfaction', c.survey, 'satisfacao-2026-12'
    from public.coin_settings c
    join public.profiles p on p.id = new.profile_id and p.status = 'approved'
    where c.survey > 0
    on conflict do nothing;
  exception when others then
    raise warning 'moeda vpa: falha ao creditar pesquisa de satisfacao: %', sqlerrm;
  end;
  return null;
end;
$function$;
revoke all on function public.coin_award_satisfaction() from public, anon, authenticated;

drop trigger if exists coin_satisfaction on public.racha_feedback;
create trigger coin_satisfaction after insert on public.racha_feedback
  for each row execute function public.coin_award_satisfaction();

drop function if exists public.racha_feedback_results();
create or replace function public.racha_feedback_results()
 returns table (profile_id uuid, full_name text, avatar_url text, location smallint, booking smallint, balance smallint, communication smallint, rules smallint, ranking smallint, events smallint, comment text, updated_at timestamptz)
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if not public.is_organizer() then
    raise exception 'Sem permissão.';
  end if;
  return query
    select f.profile_id, p.full_name::text, p.avatar_url::text, f.location, f.booking, f.balance, f.communication, f.rules, f.ranking, f.events, nullif(btrim(f.comment), ''), f.updated_at
    from public.racha_feedback f
    join public.profiles p on p.id = f.profile_id
    order by p.full_name;
end;
$function$;
revoke all on function public.racha_feedback_results() from public, anon;
grant execute on function public.racha_feedback_results() to authenticated;
