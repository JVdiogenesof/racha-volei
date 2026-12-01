-- Prêmio da Copa VPA acompanha o novo preço do racha grátis (200 Moedas VPA).
-- Só os 6 campeões atuais (lançamento único de 120 moedas) passam a 200.
update public.coin_entries
set amount = 200
where kind = 'copa_champion' and voided_at is null and amount = 120;
