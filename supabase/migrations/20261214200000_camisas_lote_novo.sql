-- Camisas em lotes: quem comprou no lote anterior pode pedir de novo.
-- Os pedidos que já existem ficam no lote 1 (valor padrão da coluna).
alter table public.shirt_orders add column if not exists batch smallint not null default 1;
alter table public.shirt_orders drop constraint if exists shirt_orders_batch_check;
alter table public.shirt_orders add constraint shirt_orders_batch_check check (batch >= 1);

-- Um pedido por pessoa e modelo em cada lote.
alter table public.shirt_orders drop constraint if exists shirt_orders_profile_model_community_unique;
alter table public.shirt_orders drop constraint if exists shirt_orders_profile_model_batch_unique;
alter table public.shirt_orders add constraint shirt_orders_profile_model_batch_unique
  unique (profile_id, model, community, batch);

-- O dono do pedido não muda o lote.
create or replace function public.guard_shirt_order_changes()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if auth.uid() is not null and not public.is_organizer() then
    if (to_jsonb(new) - array['fit','updated_at']) is distinct from
       (to_jsonb(old) - array['fit','updated_at']) and (old.paid or old.half_paid) then
      raise exception 'Pedido com pagamento: somente a modelagem pode ser alterada.';
    end if;
    if row(new.id,new.profile_id,new.community,new.model,new.batch,new.paid,new.half_paid,new.paid_at,new.marked_by,new.created_at)
      is distinct from row(old.id,old.profile_id,old.community,old.model,old.batch,old.paid,old.half_paid,old.paid_at,old.marked_by,old.created_at) then
      raise exception 'Somente organizadores podem alterar pagamentos ou a identificação do pedido.';
    end if;
  end if;
  return new;
end;
$$;
