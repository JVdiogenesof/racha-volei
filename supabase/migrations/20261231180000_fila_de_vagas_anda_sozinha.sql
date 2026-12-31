-- Fila de vagas anda sozinha: quando a oferta de 1h vence, o banco chama o site,
-- que passa a vaga para a próxima pessoa e avisa. Antes isso só acontecia quando
-- alguém mexia no racha, ou uma vez por dia (e sem aviso).
-- Publicar o código do site ANTES de aplicar este arquivo.
-- Desfazer: rodar de novo a função de 20261230200000_tarefas_periodicas_juntas.sql.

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

  -- Fila de interessados: oferta de 1h vencida passa para a próxima pessoa, com aviso.
  -- Só das 8h às 21h, para ninguém perder a vez dormindo.
  begin
    if extract(hour from now() at time zone 'America/Fortaleza') between 8 and 20 then
      perform net.http_get(
        url := 'https://rachavoleiporamor.com.br/api/cron/spot-offers',
        headers := jsonb_build_object('Authorization', 'Bearer ' || s.decrypted_secret),
        timeout_milliseconds := 20000
      )
      from vault.decrypted_secrets s
      where s.name = 'notifications_cron_secret'
        and exists (
          select 1 from public.spot_offers o
          join public.events e on e.id = o.event_id
          where o.status = 'pending' and o.expires_at <= now() and e.status in ('open', 'teams_generated')
        );
    end if;
  exception when others then
    raise warning 'tarefas-periodicas: fila de vagas falhou: %', sqlerrm;
  end;
end;
$function$;

revoke all on function public.run_periodic_tasks() from public, anon, authenticated;
