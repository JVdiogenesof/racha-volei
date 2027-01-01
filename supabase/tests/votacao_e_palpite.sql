-- Rodar só em cópia local do banco: psql -v ON_ERROR_STOP=1 -f supabase/tests/votacao_e_palpite.sql
-- Tudo dentro de uma transação que é desfeita no fim.
begin;
create temp table ids(n int primary key, id uuid default gen_random_uuid());
insert into ids(n) select generate_series(0, 12);
insert into auth.users(id) select id from ids;
insert into public.profiles(id, full_name, status, is_organizer) select id, 'Pessoa '||n, 'approved', n = 0 from ids;
grant select on ids to authenticated;
insert into public.coin_settings(id, starts_on, missions_start) values (true, '2026-11-30', '2026-12-01') on conflict (id) do nothing;
create temp table ev(k text primary key, id uuid default gen_random_uuid());
insert into ev(k) values ('liga'), ('normal');
grant select on ev to authenticated;
insert into public.events(id, date, time, created_by, num_teams, team_size, max_players, is_mini_torneio)
  select ev.id, (now() at time zone 'America/Fortaleza')::date, (now() at time zone 'America/Fortaleza')::time - interval '5 minutes', ids.id, 2, 6, 12, ev.k = 'liga' from ev, ids where ids.n = 0;
insert into public.attendance(event_id, profile_id, status) select ev.id, ids.id, 'confirmed' from ev, ids where n between 1 and 12;
create temp table tm(k text, num int, id uuid default gen_random_uuid()); insert into tm(k, num) select k, g from ev, generate_series(1, 2) g;
grant select on tm to authenticated;
insert into public.team_generations(event_id, generated_by) select ev.id, ids.id from ev, ids where n = 0;
insert into public.teams(id, generation_id, team_number, name) select tm.id, g.id, tm.num, 'T'||tm.num from tm join ev using (k) join public.team_generations g on g.event_id = ev.id;
insert into public.team_members(team_id, profile_id) select tm.id, ids.id from tm, ids where n between 1 and 12 and (n - 1) / 6 + 1 = tm.num;
update public.events set status = 'teams_generated' where id in (select id from ev);

create function pg_temp.login(p int) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub', (select id from ids where n = p), 'role', 'authenticated')::text, true) $$;
create function pg_temp.fails(p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm like p_like then return; end if; raise exception 'erro inesperado: % (esperava %)', sqlerrm, p_like; end;
  raise exception 'deveria falhar com %: %', p_like, p_sql;
end $$;
create function pg_temp.ok(p boolean, p_what text) returns void language plpgsql as $$ begin if p is not true then raise exception 'FALHOU: %', p_what; end if; raise notice 'ok: %', p_what; end $$;
create function pg_temp.e(p text) returns uuid language sql as $$ select id from ev where k = p $$;
create function pg_temp.t(p text, q int) returns uuid language sql as $$ select id from tm where k = p and num = q $$;
create function pg_temp.p(q int) returns uuid language sql as $$ select id from ids where n = q $$;

-- Palpite
set local role authenticated;
select pg_temp.login(1); select public.save_champion_guess(pg_temp.e(k), pg_temp.t(k, 2)) from ev; select public.save_champion_guess(pg_temp.e(k), pg_temp.t(k, 1)) from ev;
select pg_temp.login(2); select public.save_champion_guess(pg_temp.e(k), pg_temp.t(k, 2)) from ev;
select pg_temp.login(3); select pg_temp.ok((public.champion_guess_state(pg_temp.e('liga')) -> 'counts') = 'null'::jsonb, 'contagem escondida antes do palpite');
select pg_temp.ok((select count(*) from public.racha_guesses) = 0, 'ninguem le o palpite dos outros');
select pg_temp.fails(format('insert into public.racha_guesses values (%L,%L,%L)', pg_temp.e('liga'), pg_temp.p(3), pg_temp.t('liga', 1)), '%permission denied%');
select pg_temp.fails(format('select public.save_champion_guess(%L,%L)', pg_temp.e('liga'), pg_temp.t('normal', 1)), '%times mudaram%');
select pg_temp.fails('select public.close_mvp_polls()', '%permission denied%');
select pg_temp.fails(format('select public.coin_sync_event(%L)', pg_temp.e('liga')), '%permission denied%');
select pg_temp.login(0); select pg_temp.fails(format('select public.save_champion_guess(%L,%L)', pg_temp.e('liga'), pg_temp.t('liga', 1)), '%confirmado neste racha%');
reset role;
-- Quem palpita e sai do racha não ganha
insert into public.racha_guesses select pg_temp.e('liga'), pg_temp.p(12), pg_temp.t('liga', 1);
delete from public.team_members where profile_id = pg_temp.p(12); update public.attendance set status = 'declined' where profile_id = pg_temp.p(12);
-- Resultado
insert into public.tournament_matches(event_id, team_a_id, team_b_id, stage, score_a, score_b) select pg_temp.e('liga'), pg_temp.t('liga', 1), pg_temp.t('liga', 2), 'final', 15, 10;
insert into public.match_wins(event_id, team_id, loser_team_id, winner_score, loser_score, recorded_by) select pg_temp.e('normal'), pg_temp.t('normal', 1), pg_temp.t('normal', 2), 15, 9, pg_temp.p(0);
set local role authenticated;
select pg_temp.login(3); select pg_temp.fails(format('select public.save_champion_guess(%L,%L)', pg_temp.e(k), pg_temp.t(k, 1)), '%prazo do palpite%') from ev;
reset role;
update public.events set status = 'finished' where id in (select id from ev);
select pg_temp.ok((select array_agg(profile_id) = array[pg_temp.p(1)] and sum(amount) = 20 from public.coin_entries where kind = 'guess' and voided_at is null and event_id = pg_temp.e(k)), 'so quem acertou ganha 20: '||k) from ev;
-- Placar corrigido: quem tinha errado passa a ganhar, sem duplicar
update public.tournament_matches set score_a = 5 where event_id = pg_temp.e('liga');
select pg_temp.ok((select array_agg(profile_id) = array[pg_temp.p(2)] from public.coin_entries where kind = 'guess' and voided_at is null and event_id = pg_temp.e('liga')), 'placar corrigido troca o ganhador');
update public.tournament_matches set score_a = 15 where event_id = pg_temp.e('liga');
select pg_temp.ok((select array_agg(profile_id) = array[pg_temp.p(1)] from public.coin_entries where kind = 'guess' and voided_at is null and event_id = pg_temp.e('liga')), 'e volta');

-- Votação
select pg_temp.ok((select count(*) from public.racha_mvp_polls) = 2, 'encerrar abre a votacao');
set local role authenticated;
select pg_temp.login(1);
select pg_temp.fails(format('select public.cast_mvp_votes(%L, array[%L]::uuid[])', pg_temp.e('liga'), pg_temp.p(1)), '%votar em si%');
select pg_temp.fails(format('select public.cast_mvp_votes(%L, array[%L,%L,%L]::uuid[])', pg_temp.e('liga'), pg_temp.p(2), pg_temp.p(3), pg_temp.p(4)), '%1 ou 2%');
select pg_temp.fails(format('select public.cast_mvp_votes(%L, array[%L]::uuid[])', pg_temp.e('liga'), pg_temp.p(0)), '%jogou este racha%');
select pg_temp.login(0); select pg_temp.fails(format('select public.cast_mvp_votes(%L, array[%L]::uuid[])', pg_temp.e('liga'), pg_temp.p(1)), '%lista deste racha%');
-- liga: 1..6 votam em 7 e 8 (8 perde um voto); revotar troca o voto
select pg_temp.login(g), public.cast_mvp_votes(pg_temp.e('liga'), array[pg_temp.p(9)]), public.cast_mvp_votes(pg_temp.e('liga'), case when g = 6 then array[pg_temp.p(7)] else array[pg_temp.p(7), pg_temp.p(8)] end) from generate_series(1, 6) g;
-- normal: 7 unanime, 8 e 9 empatados em segundo
select pg_temp.login(g), public.cast_mvp_votes(pg_temp.e('normal'), array[pg_temp.p(7), pg_temp.p(8 + g % 2)]) from generate_series(1, 6) g;
select pg_temp.login(2);
select pg_temp.ok((public.mvp_poll_state(pg_temp.e('liga')) -> 'tally') = 'null'::jsonb and (public.mvp_poll_state(pg_temp.e('liga')) ->> 'voters')::int = 6, 'jogador nao ve a apuracao');
select pg_temp.ok((select count(distinct voter_id) from public.racha_mvp_votes) = 1, 'voto secreto');
select pg_temp.login(0); select pg_temp.ok(jsonb_array_length(public.mvp_poll_state(pg_temp.e('liga')) -> 'tally') = 2, 'organizacao ve a apuracao');
reset role;
select public.close_mvp_polls();
select pg_temp.ok((select bool_and(closed_at is null) from public.racha_mvp_polls), 'nao encerra antes da hora');
update public.racha_mvp_polls set closes_at = now();
set local role authenticated; select pg_temp.login(9); select pg_temp.fails(format('select public.cast_mvp_votes(%L, array[%L]::uuid[])', pg_temp.e('liga'), pg_temp.p(1)), '%prazo da vota%'); reset role;
select public.trigger_due_notifications();
select pg_temp.ok((select outcome from public.racha_mvp_polls where event_id = pg_temp.e('liga')) = 'decided' and (select (mvp_profile_id, mvp_profile_id_2) = (pg_temp.p(7), pg_temp.p(8)) from public.events where id = pg_temp.e('liga')), 'dois mais votados viram Destaque');
select pg_temp.ok((select outcome from public.racha_mvp_polls where event_id = pg_temp.e('normal')) = 'tie' and (select mvp_profile_id = pg_temp.p(7) and mvp_profile_id_2 is null from public.events where id = pg_temp.e('normal')), 'empate no segundo fica para a organizacao');
select pg_temp.ok((select count(*) from public.coin_entries where kind = 'mvp' and voided_at is null) = 3, 'moedas do destaque pagas');
select pg_temp.ok((select array_agg(kind order by kind) = array['mvp_pick', 'mvp_result'] from public.pending_event_notifications() where kind like 'mvp%'), 'avisos na fila');
-- Poucos votos e escolha da organização
update public.racha_mvp_polls set closed_at = null, outcome = null;
delete from public.racha_mvp_votes where voter_id in (select id from ids where n > 3);
update public.events set mvp_profile_id = null, mvp_profile_id_2 = null where id = pg_temp.e('normal');
select public.close_mvp_polls();
select pg_temp.ok((select outcome from public.racha_mvp_polls where event_id = pg_temp.e('normal')) = 'few_votes' and (select outcome from public.racha_mvp_polls where event_id = pg_temp.e('liga')) = 'organizer', 'poucos votos e escolha da organizacao');
rollback;
