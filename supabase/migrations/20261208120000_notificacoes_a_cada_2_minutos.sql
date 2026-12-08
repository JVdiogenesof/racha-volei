-- Menos logs no Supabase: a verificacao de avisos de lista passa de 1 para 2 minutos.
-- As janelas dos avisos sao de 10 a 20 minutos e notification_dispatches evita duplicados,
-- entao nenhum aviso se perde; nos minutos pares (ex.: abertura as 08:00) sai na hora, nos impares ate 1 minuto depois.
-- Desfazer: select cron.alter_job(4, schedule := '* * * * *');
select cron.alter_job(job_id := 4, schedule := '*/2 * * * *');
