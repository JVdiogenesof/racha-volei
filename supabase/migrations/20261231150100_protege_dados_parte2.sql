-- PARTE 2 de 2: rodar DEPOIS que o código novo estiver publicado
-- (o código antigo lê estas colunas e notas com a conta da pessoa).

-- Notas: o dono vê a própria; a organização vê as demais. As médias das telas são calculadas no servidor.
drop policy if exists "self_ratings_select" on public.self_ratings;
create policy "self_ratings_select" on public.self_ratings for select to authenticated
  using (profile_id = (select auth.uid()) or (select public.is_organizer()));
drop policy if exists "organizer_ratings_select" on public.organizer_ratings;
create policy "organizer_ratings_select" on public.organizer_ratings for select to authenticated
  using ((select public.is_full_organizer()));

-- Telefone e nascimento saem da leitura direta de profiles.
-- ATENÇÃO: coluna nova em profiles precisa de "grant select (coluna)" para o app conseguir ler.
do $$
declare cols text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
  from information_schema.columns
  where table_schema = 'public' and table_name = 'profiles' and column_name not in ('phone', 'birthdate');
  revoke select on public.profiles from anon, authenticated;
  execute format('grant select (%s) on public.profiles to authenticated', cols);
end $$;
