-- Avaliação do racha (01/12/2026): cada membro aprovado dá notas de 0 a 5 e
-- pode deixar um comentário. Aditiva. Cada pessoa só enxerga a própria resposta;
-- a organização lê os resultados por uma função que NÃO devolve quem respondeu.
create table if not exists public.racha_feedback (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  location smallint not null check (location between 0 and 5),
  booking smallint not null check (booking between 0 and 5),
  balance smallint not null check (balance between 0 and 5),
  communication smallint not null check (communication between 0 and 5),
  rules smallint not null check (rules between 0 and 5),
  events smallint not null check (events between 0 and 5),
  comment text check (comment is null or char_length(comment) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.racha_feedback enable row level security;
revoke all on public.racha_feedback from anon, authenticated;
grant select, insert on public.racha_feedback to authenticated;
grant update (location, booking, balance, communication, rules, events, comment, updated_at) on public.racha_feedback to authenticated;

drop policy if exists racha_feedback_select_own on public.racha_feedback;
create policy racha_feedback_select_own on public.racha_feedback
  for select to authenticated using (profile_id = (select auth.uid()));

drop policy if exists racha_feedback_insert_own on public.racha_feedback;
create policy racha_feedback_insert_own on public.racha_feedback
  for insert to authenticated with check (
    profile_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.status = 'approved')
  );

drop policy if exists racha_feedback_update_own on public.racha_feedback;
create policy racha_feedback_update_own on public.racha_feedback
  for update to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));

-- Resultados para a organização, sem identificar ninguém e em ordem embaralhada.
create or replace function public.racha_feedback_results()
 returns table (location smallint, booking smallint, balance smallint, communication smallint, rules smallint, events smallint, comment text, answered_on date)
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if not public.is_organizer() then
    raise exception 'Sem permissão.';
  end if;
  return query
    select f.location, f.booking, f.balance, f.communication, f.rules, f.events, nullif(btrim(f.comment), ''), f.updated_at::date
    from public.racha_feedback f
    order by random();
end;
$function$;

revoke all on function public.racha_feedback_results() from public, anon;
grant execute on function public.racha_feedback_results() to authenticated;
