-- Lançamento da Moeda VPA: no dia 29/11 só os campeões da Copa recebem moedas
-- (120 cada, no lugar do racha grátis da premiação). Os ganhos por racha passam
-- a valer a partir de 30/11. Pode rodar de novo sem duplicar.

update public.coin_settings set starts_on = date '2026-11-30' where id;

with final as (
  select m.cup_id, case when m.score_a > m.score_b then m.team_a_id else m.team_b_id end as champion_team
  from public.cup_matches m
  where m.stage = 'final' and m.score_a is not null and m.score_b is not null and m.score_a <> m.score_b
)
insert into public.coin_entries (profile_id, kind, amount, cup_id, note)
select tm.profile_id, 'copa_champion', 120, f.cup_id, 'Prêmio da Copa VPA (no lugar do racha grátis)'
from final f
join public.cup_team_members tm on tm.team_id = f.champion_team
on conflict (profile_id, cup_id) where kind = 'copa_champion' do nothing;
