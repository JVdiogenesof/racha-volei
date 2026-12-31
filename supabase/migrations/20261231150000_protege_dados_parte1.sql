-- PARTE 1 de 2: pode rodar ANTES de publicar o código novo (nada do código atual deixa de funcionar).

-- A própria linha de profiles, com telefone e nascimento.
create or replace function public.my_profile()
returns setof public.profiles
language sql stable security definer set search_path = public as $$
  select * from public.profiles where id = auth.uid();
$$;

-- Aniversários para as telas do app: só dia e mês (o ano vem sempre 2000).
create or replace function public.member_birthdays()
returns table (id uuid, full_name text, avatar_url text, birthdate date, status public.profile_status, communities text[])
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.avatar_url,
         make_date(2000, extract(month from p.birthdate)::int, extract(day from p.birthdate)::int),
         p.status, p.communities
  from public.profiles p
  where public.is_approved();
$$;

-- Telefone e nascimento de outras pessoas: só para a organização.
create or replace function public.organizer_contacts(p_ids uuid[])
returns table (id uuid, phone text, birthdate date)
language sql stable security definer set search_path = public as $$
  select p.id, p.phone, p.birthdate
  from public.profiles p
  where public.is_organizer() and p.id = any(p_ids);
$$;

revoke all on function public.my_profile() from public, anon;
revoke all on function public.member_birthdays() from public, anon;
revoke all on function public.organizer_contacts(uuid[]) from public, anon;
grant execute on function public.my_profile() to authenticated;
grant execute on function public.member_birthdays() to authenticated;
grant execute on function public.organizer_contacts(uuid[]) to authenticated;

-- Vaga confirmada sem pagar: barra só a escrita DIRETA pela conta da pessoa.
-- Pix, saldo, moedas, oferta de vaga e a organização confirmam por funções do
-- banco (que rodam como dono) ou pela chave de serviço, e passam normalmente.
create or replace function public.guard_attendance_self_confirm()
returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') or public.is_organizer() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.status = 'confirmed' or new.uses_newcomer_spot or new.uses_setter_spot then
      raise exception 'A vaga só é confirmada pelo pagamento ou pela organização.';
    end if;
  elsif (new.status = 'confirmed'
          and (old.status is distinct from 'confirmed' or new.event_id <> old.event_id or new.profile_id <> old.profile_id))
     or new.uses_newcomer_spot is distinct from old.uses_newcomer_spot
     or new.uses_setter_spot is distinct from old.uses_setter_spot then
    raise exception 'A vaga só é confirmada pelo pagamento ou pela organização.';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_attendance_self_confirm() from public, anon, authenticated;
drop trigger if exists attendance_guard_self_confirm on public.attendance;
create trigger attendance_guard_self_confirm before insert or update on public.attendance
  for each row execute function public.guard_attendance_self_confirm();

-- Quem pagou: cada um vê o próprio pagamento; a organização vê todos.
drop policy if exists "payments_select" on public.payments;
create policy "payments_select" on public.payments for select to authenticated
  using (profile_id = (select auth.uid()) or (select public.is_organizer()));
