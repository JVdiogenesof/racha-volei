-- Eventos de apoio (confra, aniversario etc.): a campanha de doacao ganha identidade
-- (logo, cor), data, local, valor minimo e a opcao de virar card na tela inicial.
-- Mudanca aditiva: todas as colunas tem valor padrao, entao a versao publicada continua funcionando.
-- Desfazer: drop das colunas novas e recriar begin_donation sem a checagem do minimo.

alter table public.donation_campaigns
  add column if not exists kind text not null default 'campanha',
  add column if not exists logo_id text,
  add column if not exists theme_id text,
  add column if not exists min_amount numeric(10,2),
  add column if not exists event_date date,
  add column if not exists event_time time,
  add column if not exists location text,
  add column if not exists show_on_home boolean not null default false;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'donation_campaigns_kind_check') then
    alter table public.donation_campaigns
      add constraint donation_campaigns_kind_check check (kind in ('campanha', 'confra', 'evento'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'donation_campaigns_min_amount_check') then
    alter table public.donation_campaigns
      add constraint donation_campaigns_min_amount_check check (min_amount is null or (min_amount >= 1 and min_amount <= 5000));
  end if;
end $$;

-- Mesma funcao de antes, mais a checagem do valor minimo do evento.
create or replace function public.begin_donation(p_campaign_id uuid, p_amount numeric)
returns table(payment_intent_id uuid)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_amount numeric(10,2) := round(p_amount, 2);
  v_min numeric(10,2);
  v_id uuid;
begin
  if v_uid is null then raise exception 'Entre na sua conta novamente.'; end if;
  if not exists (select 1 from public.profiles where id = v_uid) then raise exception 'Complete seu cadastro para apoiar.'; end if;
  select min_amount into v_min from public.donation_campaigns where id = p_campaign_id and active;
  if not found then raise exception 'Esta campanha foi encerrada.'; end if;
  if v_amount is null or v_amount < 1 then raise exception 'O valor mínimo é R$ 1,00.'; end if;
  if v_min is not null and v_amount < v_min then
    raise exception 'O valor mínimo deste evento é R$ %.', to_char(v_min, 'FM999990D00');
  end if;
  if v_amount > 5000 then raise exception 'O valor máximo por Pix é R$ 5.000,00.'; end if;
  if (select count(*) from public.donation_intents where profile_id = v_uid and status = 'pending' and expires_at > now()) >= 10 then
    raise exception 'Você já tem vários códigos Pix em aberto. Pague um deles ou espere vencer.';
  end if;
  insert into public.donation_intents (campaign_id, profile_id, amount, expires_at)
  values (p_campaign_id, v_uid, v_amount, now() + interval '30 minutes')
  returning id into v_id;
  return query select v_id;
end;
$function$;
