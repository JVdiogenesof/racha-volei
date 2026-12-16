-- Registro das falhas que acontecem no celular das pessoas, para dar para
-- investigar depois. Só o servidor/organização lê (RLS sem política); a
-- gravação é pela função abaixo, com limite por pessoa e guarda de 30 dias.
create table if not exists public.client_errors (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  profile_id uuid references public.profiles(id) on delete set null,
  kind text not null,
  path text not null,
  message text not null,
  stack text,
  user_agent text
);
create index if not exists client_errors_created_idx on public.client_errors (created_at desc);
alter table public.client_errors enable row level security;
revoke all on public.client_errors from anon, authenticated;

create or replace function public.log_client_error(p_kind text, p_path text, p_message text, p_stack text, p_user_agent text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare
  v_profile uuid;
begin
  select id into v_profile from public.profiles where id = auth.uid();
  if v_profile is null or coalesce(p_message, '') = '' then return; end if;
  if (select count(*) from public.client_errors where profile_id = v_profile and created_at > now() - interval '1 hour') >= 20 then return; end if;
  delete from public.client_errors where created_at < now() - interval '30 days';
  insert into public.client_errors (profile_id, kind, path, message, stack, user_agent)
  values (v_profile, left(coalesce(p_kind, 'erro'), 20), left(coalesce(p_path, ''), 200), left(p_message, 500), left(p_stack, 2000), left(p_user_agent, 300));
end;
$$;
revoke all on function public.log_client_error(text, text, text, text, text) from public, anon;
grant execute on function public.log_client_error(text, text, text, text, text) to authenticated;
