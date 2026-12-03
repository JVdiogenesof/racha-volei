-- Vaga garantida pela organização agora tem lote (1 ou 2).
--
-- Antes toda vaga garantida entrava como confirmada e ocupava o Lote 1, então
-- 10 vagas garantidas deixavam pouco para o público. Agora a organização
-- escolhe, antes de a lista abrir, quais garantidas ficam no Lote 2.
--
-- Como funciona: quem é garantido no Lote 2 continua confirmado (entra na lista
-- e nos times normalmente), mas enquanto o Lote 2 não abre a vaga dele sai da
-- conta do Lote 1. Na prática o limite que o público enxerga sobe na mesma
-- quantidade: event_public_capacity = Lote 1 + garantidos do Lote 2. Todas as
-- regras que já usam essa função (reserva Pix, fila de espera, aceitar oferta,
-- pagamento atrasado) passam a respeitar isso sem mudar. A capacidade total do
-- racha continua valendo para todo mundo.
--
-- Mudança aditiva e compatível com o app publicado: tudo que já existe fica
-- como estava (batch padrão = 1) e a lock_event_participant antiga, com 3
-- argumentos, continua funcionando (o novo argumento tem valor padrão).

alter table public.event_locked_players
  add column if not exists batch smallint not null default 1;

alter table public.event_locked_players drop constraint if exists event_locked_players_batch_check;
alter table public.event_locked_players
  add constraint event_locked_players_batch_check check (batch in (1, 2));

comment on column public.event_locked_players.batch is
  'Lote da vaga garantida: 1 (padrão) ou 2. Garantidos do Lote 2 não ocupam o Lote 1 enquanto o Lote 2 não abre.';

-- Quantos garantidos do Lote 2 estão confirmados neste racha.
create or replace function public.event_lote2_held(p_event_id uuid)
returns integer
language sql
stable
security definer
set search_path to 'public'
as $function$
  select count(*)::integer
  from public.event_locked_players l
  join public.attendance a
    on a.event_id = l.event_id and a.profile_id = l.profile_id and a.status = 'confirmed'
  where l.event_id = p_event_id and l.batch = 2;
$function$;

-- Mesma contagem para vários rachas de uma vez (telas de início e lista).
create or replace function public.event_lote2_held_counts(p_event_ids uuid[])
returns table (event_id uuid, held integer)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select l.event_id, count(*)::integer
  from public.event_locked_players l
  join public.attendance a
    on a.event_id = l.event_id and a.profile_id = l.profile_id and a.status = 'confirmed'
  where l.batch = 2 and l.event_id = any(p_event_ids)
  group by l.event_id;
$function$;

-- Vagas que o público pode ocupar agora: Lote 1 (mais os garantidos do Lote 2,
-- que já estão dentro da lista) até o Lote 2 abrir; depois, todas.
create or replace function public.event_public_capacity(p_event public.events)
returns integer
language sql
stable
set search_path to 'public'
as $function$
  select case
    when p_event.first_batch_spots is not null
      and p_event.second_batch_opens_at is not null
      and p_event.second_batch_opens_at > now()
    then least(
      p_event.first_batch_spots + public.event_lote2_held(p_event.id),
      coalesce(p_event.max_players, p_event.num_teams * p_event.team_size)
    )
    else coalesce(p_event.max_players, p_event.num_teams * p_event.team_size)
  end;
$function$;

-- Contagem das telas: o limite do Lote 1 já vem com os garantidos do Lote 2.
create or replace function public.event_spot_counts(p_event_id uuid)
returns table (
  confirmed_total integer,
  confirmed_setters integer,
  reserved_total integer,
  reserved_setters integer,
  capacity integer,
  first_batch_spots integer,
  second_batch_opens_at timestamptz,
  server_now timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*) from public.attendance a where a.event_id = e.id and a.status = 'confirmed')::integer,
    (select count(*) from public.attendance a where a.event_id = e.id and a.status = 'confirmed' and a.uses_setter_spot)::integer,
    (select count(*) from public.event_payment_intents i
      where i.event_id = e.id and i.status = 'pending' and i.reserves_capacity and i.reservation_expires_at > now())::integer,
    (select count(*) from public.event_payment_intents i
      where i.event_id = e.id and i.status = 'pending' and i.reserves_capacity and i.reservation_expires_at > now() and i.uses_setter_spot)::integer,
    coalesce(e.max_players, e.num_teams * e.team_size),
    case
      when e.first_batch_spots is null then null
      else least(e.first_batch_spots + public.event_lote2_held(e.id), coalesce(e.max_players, e.num_teams * e.team_size))
    end,
    e.second_batch_opens_at,
    now()
  from public.events e
  where e.id = p_event_id;
$$;

-- Garantir vaga agora aceita o lote. Troca a função de 3 argumentos por uma de
-- 4 (o lote tem valor padrão 1), para não existirem duas versões ambíguas.
drop function if exists public.lock_event_participant(uuid, uuid, text);

create or replace function public.lock_event_participant(
  p_event_id uuid,
  p_profile_id uuid,
  p_note text default null,
  p_batch smallint default 1
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_event public.events%rowtype;
begin
  if not public.is_organizer() then
    raise exception 'Somente organizadores podem garantir vagas.';
  end if;
  if p_profile_id is null then
    raise exception 'Escolha uma pessoa para garantir a vaga.';
  end if;
  if p_batch is null or p_batch not in (1, 2) then
    raise exception 'Escolha o Lote 1 ou o Lote 2 para esta vaga garantida.';
  end if;

  select * into v_event from public.events where id = p_event_id for update;
  if not found then raise exception 'Racha não encontrado.'; end if;
  if v_event.status in ('finished', 'cancelled', 'in_progress') then
    raise exception 'Este racha não aceita vagas garantidas.';
  end if;

  perform public.confirm_event_participant(p_event_id, p_profile_id);

  insert into public.event_locked_players (event_id, profile_id, locked_by, note, batch)
  values (p_event_id, p_profile_id, auth.uid(), nullif(trim(coalesce(p_note, '')), ''), p_batch)
  on conflict (event_id, profile_id) do update
    set note = excluded.note, locked_by = excluded.locked_by, locked_at = now(), batch = excluded.batch;
end;
$function$;

-- Muda o lote de uma vaga já garantida (antes ou depois de a lista abrir).
create or replace function public.set_locked_participant_batch(
  p_event_id uuid,
  p_profile_id uuid,
  p_batch smallint
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.is_organizer() then
    raise exception 'Somente organizadores podem mudar o lote de uma vaga garantida.';
  end if;
  if p_batch is null or p_batch not in (1, 2) then
    raise exception 'Escolha o Lote 1 ou o Lote 2 para esta vaga garantida.';
  end if;

  perform 1 from public.events where id = p_event_id for update;
  if not found then raise exception 'Racha não encontrado.'; end if;

  update public.event_locked_players
  set batch = p_batch
  where event_id = p_event_id and profile_id = p_profile_id;
  if not found then raise exception 'Essa pessoa não tem vaga garantida neste racha.'; end if;
end;
$function$;

revoke all on function public.event_lote2_held(uuid) from public, anon;
grant execute on function public.event_lote2_held(uuid) to authenticated, service_role;
revoke all on function public.event_lote2_held_counts(uuid[]) from public, anon;
grant execute on function public.event_lote2_held_counts(uuid[]) to authenticated, service_role;
revoke all on function public.lock_event_participant(uuid, uuid, text, smallint) from public, anon;
grant execute on function public.lock_event_participant(uuid, uuid, text, smallint) to authenticated, service_role;
revoke all on function public.set_locked_participant_batch(uuid, uuid, smallint) from public, anon;
grant execute on function public.set_locked_participant_batch(uuid, uuid, smallint) to authenticated, service_role;
