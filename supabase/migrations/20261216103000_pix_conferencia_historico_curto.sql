-- A conferência do Pix roda a cada minuto: o histórico dela fica só 1 dia,
-- os demais seguem com 7 dias. Mantém o banco leve.
select cron.alter_job(
  (select jobid from cron.job where jobname = 'purge-pix-cron-run-history'),
  command := $cmd$
    delete from cron.job_run_details where end_time < now() - interval '7 days';
    delete from cron.job_run_details
    where jobid = (select jobid from cron.job where jobname = 'conferir-pix-mercado-pago')
      and end_time < now() - interval '1 day';
  $cmd$
);
