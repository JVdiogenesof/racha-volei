-- Loja VPA fechada por enquanto: só JV e Vidal compram. Para abrir para todos,
-- basta a função abaixo devolver true (e mudar canSeeStore em src/lib/store.ts).
create or replace function public.store_open_for(p_profile uuid)
returns boolean
language sql
immutable
set search_path = public
as $function$
  select p_profile in (
    'ea6c4b3a-a774-4ccd-a705-c14220193812'::uuid, -- JV
    '8048d01b-6fca-4b92-afb4-22677d392d47'::uuid  -- Vidal
  );
$function$;

revoke all on function public.store_open_for(uuid) from public, anon, authenticated;

-- Trava a compra no banco, para ninguém comprar chamando a função direto.
create or replace function public.guard_store_closed()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
begin
  if not public.store_open_for(new.profile_id) then
    raise exception 'A loja ainda não está aberta.';
  end if;
  return new;
end;
$function$;

revoke all on function public.guard_store_closed() from public, anon, authenticated;

drop trigger if exists guard_store_closed on public.coin_entries;
create trigger guard_store_closed
  before insert on public.coin_entries
  for each row when (new.kind = 'store_item')
  execute function public.guard_store_closed();
