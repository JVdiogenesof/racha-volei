-- A organização passa a ver quem deu cada avaliação (pedido de 01/12/2026).
-- A função de resultados agora devolve a pessoa; a tabela segue só com a própria linha para cada um.
drop function if exists public.racha_feedback_results();

create or replace function public.racha_feedback_results()
 returns table (profile_id uuid, full_name text, avatar_url text, location smallint, booking smallint, balance smallint, communication smallint, rules smallint, events smallint, comment text, updated_at timestamptz)
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if not public.is_organizer() then
    raise exception 'Sem permissão.';
  end if;
  return query
    select f.profile_id, p.full_name::text, p.avatar_url::text, f.location, f.booking, f.balance, f.communication, f.rules, f.events, nullif(btrim(f.comment), ''), f.updated_at
    from public.racha_feedback f
    join public.profiles p on p.id = f.profile_id
    order by p.full_name;
end;
$function$;

revoke all on function public.racha_feedback_results() from public, anon;
grant execute on function public.racha_feedback_results() to authenticated;
