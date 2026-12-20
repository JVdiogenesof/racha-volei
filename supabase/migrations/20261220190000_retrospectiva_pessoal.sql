-- Retrospectiva pessoal do ano: um resumo pronto por atleta, gerado fora do app
-- (números de todos os rachas do ano) e gravado aqui. Cada pessoa só lê o seu.
create table if not exists public.year_recaps (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  year integer not null,
  data jsonb not null,
  seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (profile_id, year)
);

alter table public.year_recaps enable row level security;
revoke all on public.year_recaps from anon, authenticated;
grant select on public.year_recaps to authenticated;

drop policy if exists year_recaps_select_own on public.year_recaps;
create policy year_recaps_select_own on public.year_recaps
  for select to authenticated
  using (profile_id = auth.uid());

-- Marca que a pessoa já viu, para a retrospectiva não abrir sozinha de novo.
create or replace function public.mark_year_recap_seen(p_year integer)
returns void
language sql
security definer
set search_path = public
as $function$
  update public.year_recaps
     set seen_at = coalesce(seen_at, now())
   where profile_id = auth.uid() and year = p_year;
$function$;

revoke all on function public.mark_year_recap_seen(integer) from public, anon;
grant execute on function public.mark_year_recap_seen(integer) to authenticated;
