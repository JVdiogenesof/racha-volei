-- Preços pedidos em 01/12/2026, depois da projeção do caixa:
-- racha grátis passa de 100 para 200 Moedas VPA e o bônus de ranking, de 50 para 75.
-- Ninguém tinha resgate em aberto; quem já gastou nunca é afetado (a devolução
-- sempre devolve o que a pessoa pagou). Também dá para mudar em /admin/moedas.
update public.coin_settings set free_racha_cost = 200, boost_cost = 75 where id;
