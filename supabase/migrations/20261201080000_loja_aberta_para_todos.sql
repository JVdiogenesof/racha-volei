-- Loja VPA aberta para todos os membros (01/12/2026). A trava de compra
-- (guard_store_closed) continua instalada; ela só deixa de bloquear.
create or replace function public.store_open_for(p_profile uuid)
returns boolean
language sql
immutable
set search_path = public
as $function$
  select true;
$function$;
