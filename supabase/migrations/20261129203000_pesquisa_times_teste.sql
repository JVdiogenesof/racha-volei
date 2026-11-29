-- Pesquisa dos times em fase de teste: só os testadores (JV e Vidal) participam
-- até um organizador liberar para todos. No teste eles podem apagar a própria
-- resposta para sortear outros times.

alter table public.team_survey_settings
  add column if not exists test_only boolean not null default true,
  add column if not exists tester_ids uuid[] not null default '{}';

update public.team_survey_settings
set test_only = true,
    tester_ids = array['ea6c4b3a-a774-4ccd-a705-c14220193812', '8048d01b-6fca-4b92-afb4-22677d392d47']::uuid[]
where id;

grant update (test_only) on public.team_survey_settings to authenticated;
grant delete on public.team_survey_responses to authenticated;

drop policy if exists team_survey_responses_insert_own on public.team_survey_responses;
create policy team_survey_responses_insert_own on public.team_survey_responses
  for insert to authenticated with check (
    profile_id = (select auth.uid())
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.status = 'approved')
    and exists (
      select 1 from public.team_survey_settings s
      where s.active and (not s.test_only or (select auth.uid()) = any (s.tester_ids))
    )
  );

drop policy if exists team_survey_responses_update_own on public.team_survey_responses;
create policy team_survey_responses_update_own on public.team_survey_responses
  for update to authenticated
  using (
    profile_id = (select auth.uid())
    and exists (
      select 1 from public.team_survey_settings s
      where s.active and (not s.test_only or (select auth.uid()) = any (s.tester_ids))
    )
  )
  with check (profile_id = (select auth.uid()));

-- Apagar: só testador, só durante o teste, só a própria.
drop policy if exists team_survey_responses_delete_test on public.team_survey_responses;
create policy team_survey_responses_delete_test on public.team_survey_responses
  for delete to authenticated
  using (
    profile_id = (select auth.uid())
    and exists (select 1 from public.team_survey_settings s where s.test_only and (select auth.uid()) = any (s.tester_ids))
  );
