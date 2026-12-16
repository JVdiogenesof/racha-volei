-- Rede de segurança do Pix: a cada minuto, se existe Pix recente ainda sem
-- baixa, chama a rota que confere o pedido no Mercado Pago. Sem Pix aberto,
-- não chama nada. As respostas do pg_net são apagadas pelo próprio pg_net.
select cron.unschedule('conferir-pix-mercado-pago')
where exists (select 1 from cron.job where jobname = 'conferir-pix-mercado-pago');

select cron.schedule(
  'conferir-pix-mercado-pago',
  '* * * * *',
  $job$
  select net.http_get(url := 'https://rachavoleiporamor.com.br/api/cron/pix-reconcile', timeout_milliseconds := 55000)
  where exists (
    select 1 from public.event_payment_intents i
    where i.provider = 'mercado_pago'
      and i.status in ('pending', 'expired')
      and i.provider_order_id is not null
      and i.created_at > now() - interval '35 minutes'
      and not exists (
        select 1 from public.payments p
        where p.event_id = i.event_id and p.profile_id = i.profile_id and p.paid
      )
  );
  $job$
);
