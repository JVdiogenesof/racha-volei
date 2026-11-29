-- Chamada do dia da Copa: quem já chegou na quadra. Uma linha por pessoa que
-- chegou (desmarcar apaga a linha). Todos os logados veem; só organizador marca.
-- Aditiva: não altera nada do que já existe.

create table if not exists public.cup_checkins (
  cup_id uuid not null references public.cups(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  arrived_at timestamptz not null default now(),
  marked_by uuid default auth.uid() references public.profiles(id) on delete set null,
  primary key (cup_id, profile_id)
);

alter table public.cup_checkins enable row level security;

revoke all on public.cup_checkins from anon, authenticated;
grant select, insert, delete on public.cup_checkins to authenticated;

drop policy if exists cup_checkins_select on public.cup_checkins;
create policy cup_checkins_select on public.cup_checkins
  for select to authenticated using (true);

drop policy if exists cup_checkins_insert_organizer on public.cup_checkins;
create policy cup_checkins_insert_organizer on public.cup_checkins
  for insert to authenticated with check ((select public.is_organizer()));

drop policy if exists cup_checkins_delete_organizer on public.cup_checkins;
create policy cup_checkins_delete_organizer on public.cup_checkins
  for delete to authenticated using ((select public.is_organizer()));
