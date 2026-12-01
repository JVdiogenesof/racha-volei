-- Jogos de um mesmo racha gravados com o horário idêntico não tinham ordem
-- definida (aconteceu com os 8 jogos de 29/11/2026), o que muda a conta da
-- sequência de vitórias a cada leitura. Guarda a ordem em que estão gravados,
-- somando microssegundos. Placares, times e jogadores não mudam.
with empatados as (
  select id, row_number() over (partition by event_id, recorded_at order by ctid) - 1 as posicao,
         count(*) over (partition by event_id, recorded_at) as total
  from public.match_wins
)
update public.match_wins w
set recorded_at = w.recorded_at + (e.posicao * interval '1 microsecond')
from empatados e
where w.id = e.id and e.total > 1 and e.posicao > 0;
