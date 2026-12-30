-- Menos registros (logs) no Supabase: quatro tarefas agendadas viram uma só, a cada 2 minutos.
-- Antes: cerca de 2.700 execuções por dia (Pix a cada minuto, avisos a cada 2, vencer reservas
-- e cobrança dos classificados a cada 5). Agora: 720.
--
-- Nada muda para quem usa o site:
-- * a tela do Pix e o aviso do Mercado Pago continuam confirmando na hora; aqui é só a
--   conferência de segurança, que passa de 1 para 2 minutos;
-- * avisos de lista seguem de 2 em 2 minutos;
-- * vencer reservas e a cobrança dos classificados ficam até mais frequentes (5 para 2 minutos).
--
-- Cada passo tem o próprio tratamento de erro: se um falhar, os outros rodam mesmo assim.
--
-- Desfazer:
--   select cron.unschedule('tarefas-periodicas');
--   select cron.alter_job(jobid, active := true) from cron.job where jobname in
--     ('expire-event-payment-reservations', 'dispatch-list-notifications', 'sweep-invite-payments', 'conferir-pix-mercado-pago');

create or replace function public.run_periodic_tasks()
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  begin
    perform public.expire_event_payment_reservations();
  exception when others then
    raise warning 'tarefas-periodicas: vencer reservas falhou: %', sqlerrm;
  end;

  begin
    perform public.trigger_due_notifications();
  exception when others then
    raise warning 'tarefas-periodicas: avisos de lista falhou: %', sqlerrm;
  end;

  begin
    perform public.sweep_invite_payments();
  exception when others then
    raise warning 'tarefas-periodicas: cobranca dos classificados falhou: %', sqlerrm;
  end;

  -- Só chama o site quando há Pix recente sem baixa.
  begin
    perform net.http_get(url := 'https://rachavoleiporamor.com.br/api/cron/pix-reconcile', timeout_milliseconds := 55000)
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
  exception when others then
    raise warning 'tarefas-periodicas: conferir Pix falhou: %', sqlerrm;
  end;
end;
$function$;

revoke all on function public.run_periodic_tasks() from public, anon, authenticated;

select cron.schedule('tarefas-periodicas', '*/2 * * * *', 'select public.run_periodic_tasks();');

-- As antigas ficam desligadas (não apagadas), para poder voltar atrás.
select cron.alter_job(jobid, active := false)
from cron.job
where jobname in ('expire-event-payment-reservations', 'dispatch-list-notifications', 'sweep-invite-payments', 'conferir-pix-mercado-pago');

-- Histórico da tarefa frequente guardado só por 1 dia, como já era com a do Pix.
select cron.alter_job(
  (select jobid from cron.job where jobname = 'purge-pix-cron-run-history'),
  command := $cmd$
    delete from cron.job_run_details where end_time < now() - interval '7 days';
    delete from cron.job_run_details
    where jobid in (select jobid from cron.job where jobname in ('conferir-pix-mercado-pago', 'tarefas-periodicas'))
      and end_time < now() - interval '1 day';
  $cmd$
);
