-- Protecao (etapa 2): funcoes de gatilho (trigger) nao precisam ser chamaveis
-- por ninguem pela API (/rest/v1/rpc). O Postgres dispara gatilhos sem checar
-- EXECUTE, entao fechar o acesso nao muda o funcionamento do site.
-- Mudanca so de permissao, sem apagar nada; desfazer = GRANT EXECUTE ... TO authenticated.
revoke execute on function public.coin_award_survey() from public, anon, authenticated;
revoke execute on function public.coin_on_attendance_change() from public, anon, authenticated;
revoke execute on function public.coin_on_event_change() from public, anon, authenticated;
revoke execute on function public.coin_on_payment_change() from public, anon, authenticated;
revoke execute on function public.coin_on_result_change() from public, anon, authenticated;
revoke execute on function public.enforce_pre_tournament_eligibility() from public, anon, authenticated;
revoke execute on function public.enforce_pre_tournament_payment_eligibility() from public, anon, authenticated;
revoke execute on function public.guard_profile_privileged_columns() from public, anon, authenticated;
revoke execute on function public.mark_exempt_attendance_paid() from public, anon, authenticated;
