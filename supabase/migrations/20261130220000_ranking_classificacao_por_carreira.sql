-- "Em classificação" passa a valer só para quem ainda não completou 2 rachas no
-- VPA ao todo (antes eram 2 dentro dos últimos 8). Esta função conta, no banco,
-- quantos rachas cada pessoa já jogou -- com a mesma regra de presença do site:
-- confirmado ou no último time gerado, mais os ajustes manuais ligados ao racha.
-- Entram membros aprovados e quem foi removido por faltas (segue no ranking).
-- Roda com as permissões de quem chama (as policies continuam valendo).

create or replace function public.ranking_career_events(p_community text)
returns table (profile_id uuid, total integer, before_latest integer)
language sql
stable
security invoker
set search_path = public
as $function$
  with finished as (
    select e.id, row_number() over (order by e.date desc, e.id) as recency
    from public.events e
    where e.community::text = p_community and e.status = 'finished' and e.counts_for_ranking
  ),
  latest_generation as (
    select distinct on (g.event_id) g.id, g.event_id
    from public.team_generations g
    join finished f on f.id = g.event_id
    order by g.event_id, g.generated_at desc
  ),
  played as (
    select a.event_id, a.profile_id
    from public.attendance a
    join finished f on f.id = a.event_id
    where a.status = 'confirmed'
    union
    select g.event_id, m.profile_id
    from latest_generation g
    join public.teams t on t.generation_id = g.id
    join public.team_members m on m.team_id = t.id
  ),
  adjusted as (
    select r.event_id, r.profile_id, sum(r.delta) as delta
    from public.ranking_adjustments r
    join finished f on f.id = r.event_id
    where r.metric = 'attendance' and r.community::text = p_community
    group by r.event_id, r.profile_id
  ),
  presence as (
    select coalesce(p.event_id, a.event_id) as event_id, coalesce(p.profile_id, a.profile_id) as profile_id
    from played p
    full join adjusted a on a.event_id = p.event_id and a.profile_id = p.profile_id
    where case when coalesce(a.delta, 0) <> 0 then a.delta > 0 else p.profile_id is not null end
  )
  select pr.id, count(*)::integer, (count(*) filter (where f.recency > 1))::integer
  from presence x
  join finished f on f.id = x.event_id
  join public.profiles pr on pr.id = x.profile_id
  where pr.status = 'approved' or (pr.status = 'removed' and pr.absence_removed_at is not null)
  group by pr.id
$function$;

revoke all on function public.ranking_career_events(text) from public, anon;
grant execute on function public.ranking_career_events(text) to authenticated;
