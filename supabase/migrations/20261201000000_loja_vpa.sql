-- Loja VPA: itens de visual exclusivos, comprados com Moedas VPA.
-- O banco é quem manda no preço, na posse e em quem pode usar cada item.

create table if not exists public.store_items (
  id text primary key,
  kind text not null check (kind in ('frame', 'banner', 'effect')),
  -- id do desenho no catálogo do app (moldura, banner ou efeito)
  ref_id text not null,
  name text not null,
  price integer not null check (price > 0),
  active boolean not null default true,
  sort_order integer not null default 0,
  unique (kind, ref_id)
);

alter table public.store_items enable row level security;
revoke all on public.store_items from anon, authenticated;
grant select on public.store_items to authenticated;
drop policy if exists store_items_select on public.store_items;
create policy store_items_select on public.store_items for select to authenticated using (true);

insert into public.store_items (id, kind, ref_id, name, price, sort_order) values
  ('effect:loja-liga', 'effect', 'loja-liga', 'Neon da Liga', 40, 10),
  ('effect:loja-holofotes', 'effect', 'loja-holofotes', 'Noite de Holofotes', 40, 11),
  ('effect:loja-moedas', 'effect', 'loja-moedas', 'Chuva de Moedas VPA', 40, 12),
  ('banner:loja-liga', 'banner', 'loja-liga', 'Quadra Neon', 60, 20),
  ('banner:loja-tesouro', 'banner', 'loja-tesouro', 'Tesouro VPA', 60, 21),
  ('banner:loja-cortada', 'banner', 'loja-cortada', 'Cortada Elétrica', 60, 22),
  ('frame:loja-liga', 'frame', 'loja-liga', 'Anel da Liga', 80, 30),
  ('frame:loja-moeda', 'frame', 'loja-moeda', 'Moeda de Ouro', 80, 31),
  ('frame:loja-holo', 'frame', 'loja-holo', 'Holográfica', 80, 32)
on conflict (id) do nothing;

-- A compra é um lançamento do extrato, como as outras recompensas.
alter table public.coin_entries add column if not exists item_id text references public.store_items(id);
alter table public.coin_entries drop constraint if exists coin_entries_kind_check;
alter table public.coin_entries add constraint coin_entries_kind_check
  check (kind in ('presence', 'champion', 'mvp', 'survey', 'copa_champion', 'adjust', 'free_racha', 'rank_boost', 'store_item'));
create unique index if not exists coin_entries_item_once on public.coin_entries (profile_id, item_id)
  where kind = 'store_item' and voided_at is null;

create or replace function public.buy_store_item(p_item_id text)
returns void
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_profile uuid := auth.uid();
  i public.store_items%rowtype;
begin
  if v_profile is null then raise exception 'Entre na sua conta.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('coin:' || v_profile::text, 0));
  if not exists (select 1 from public.profiles where id = v_profile and status = 'approved') then
    raise exception 'As moedas são só para membros aprovados.';
  end if;
  select * into i from public.store_items where id = p_item_id and active;
  if i.id is null then raise exception 'Esse item não está à venda.'; end if;
  if exists (select 1 from public.coin_entries where profile_id = v_profile and item_id = i.id and kind = 'store_item' and voided_at is null) then
    raise exception 'Você já tem esse item.';
  end if;
  if public.coin_balance(v_profile) < i.price then
    raise exception 'Você precisa de % moedas VPA para esse item.', i.price;
  end if;
  insert into public.coin_entries (profile_id, kind, amount, item_id, note, created_by)
  values (v_profile, 'store_item', -i.price, i.id, i.name, v_profile);
end;
$function$;

revoke all on function public.buy_store_item(text) from public, anon;
grant execute on function public.buy_store_item(text) to authenticated;

-- Ninguém usa item da loja sem ter comprado, nem mexendo direto no próprio perfil.
create or replace function public.guard_store_cosmetics()
returns trigger
language plpgsql
security definer
set search_path = public
as $function$
declare
  wanted record;
begin
  for wanted in
    select v.kind, v.ref
    from (values
      ('frame', new.avatar_frame, case when tg_op = 'UPDATE' then old.avatar_frame end),
      ('banner', new.profile_banner, case when tg_op = 'UPDATE' then old.profile_banner end),
      ('effect', new.profile_effect, case when tg_op = 'UPDATE' then old.profile_effect end)
    ) as v(kind, ref, before)
    where v.ref is not null and v.ref is distinct from v.before
  loop
    if exists (select 1 from public.store_items s where s.kind = wanted.kind and s.ref_id = wanted.ref)
       and not exists (
         select 1 from public.coin_entries c join public.store_items s on s.id = c.item_id
         where c.profile_id = new.id and c.kind = 'store_item' and c.voided_at is null
           and s.kind = wanted.kind and s.ref_id = wanted.ref
       ) then
      raise exception 'Esse item é da Loja VPA: compre antes de usar.';
    end if;
  end loop;
  return new;
end;
$function$;

revoke all on function public.guard_store_cosmetics() from public, anon, authenticated;

drop trigger if exists guard_store_cosmetics on public.profiles;
create trigger guard_store_cosmetics
  before insert or update of avatar_frame, profile_banner, profile_effect on public.profiles
  for each row execute function public.guard_store_cosmetics();
