-- Pesquisa de equilíbrio dos times: cada membro avalia times e confrontos
-- sorteados para ele. Só coleta opinião; não muda notas nem a formação dos times.
-- Aditiva: não altera nada do que já existe.

create table if not exists public.team_survey_settings (
  id boolean primary key default true check (id),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.team_survey_settings (id) values (true) on conflict (id) do nothing;

create table if not exists public.team_survey_responses (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  -- Times e confrontos mostrados para a pessoa (ids dos jogadores), fixos depois de criados.
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  -- Respostas por posição do item: {"0": {...}, "1": {...}}.
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

alter table public.team_survey_settings enable row level security;
alter table public.team_survey_responses enable row level security;

revoke all on public.team_survey_settings from anon, authenticated;
revoke all on public.team_survey_responses from anon, authenticated;
grant select on public.team_survey_settings to authenticated;
grant update (active, updated_at) on public.team_survey_settings to authenticated;
grant select, insert on public.team_survey_responses to authenticated;
-- Depois de criados, os itens não mudam: só respostas e datas.
grant update (answers, updated_at, completed_at) on public.team_survey_responses to authenticated;

drop policy if exists team_survey_settings_select on public.team_survey_settings;
create policy team_survey_settings_select on public.team_survey_settings
  for select to authenticated using (true);
drop policy if exists team_survey_settings_update_organizer on public.team_survey_settings;
create policy team_survey_settings_update_organizer on public.team_survey_settings
  for update to authenticated using ((select public.is_organizer())) with check ((select public.is_organizer()));

drop policy if exists team_survey_responses_select on public.team_survey_responses;
create policy team_survey_responses_select on public.team_survey_responses
  for select to authenticated using (profile_id = (select auth.uid()) or (select public.is_organizer()));
drop policy if exists team_survey_responses_insert_own on public.team_survey_responses;
create policy team_survey_responses_insert_own on public.team_survey_responses
  for insert to authenticated with check (
    profile_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.status = 'approved')
    and exists (select 1 from public.team_survey_settings s where s.active)
  );
drop policy if exists team_survey_responses_update_own on public.team_survey_responses;
create policy team_survey_responses_update_own on public.team_survey_responses
  for update to authenticated
  using (profile_id = (select auth.uid()) and exists (select 1 from public.team_survey_settings s where s.active))
  with check (profile_id = (select auth.uid()));

-- Grava uma resposta sem sobrescrever as outras e marca a conclusão sozinho.
create or replace function public.save_team_survey_answer(p_index integer, p_answer jsonb)
 returns integer
 language plpgsql
 security invoker
 set search_path to 'public'
as $function$
declare
  v_answered integer;
begin
  update public.team_survey_responses r
  set answers = r.answers || jsonb_build_object(p_index::text, p_answer),
      updated_at = now(),
      completed_at = case
        when (select count(*) from jsonb_object_keys(r.answers || jsonb_build_object(p_index::text, p_answer))) >= jsonb_array_length(r.items)
        then coalesce(r.completed_at, now())
        else r.completed_at
      end
  where r.profile_id = auth.uid()
    and p_index >= 0 and p_index < jsonb_array_length(r.items)
  returning (select count(*) from jsonb_object_keys(r.answers))::integer into v_answered;
  if v_answered is null then
    raise exception 'Não foi possível salvar a resposta.';
  end if;
  return v_answered;
end;
$function$;

revoke all on function public.save_team_survey_answer(integer, jsonb) from public, anon;
grant execute on function public.save_team_survey_answer(integer, jsonb) to authenticated;
