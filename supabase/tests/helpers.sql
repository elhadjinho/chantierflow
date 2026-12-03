-- Outils de test partagés (schéma `tests`).
create schema if not exists tests;
grant usage on schema tests to anon, authenticated;

create or replace function tests.eq(p_actual anyelement, p_expected anyelement, p_msg text) returns void
language plpgsql as $$
begin
  if p_actual is distinct from p_expected then
    raise exception 'ÉCHEC : % — obtenu %, attendu %', p_msg, p_actual, p_expected;
  end if;
  raise notice 'ok : %', p_msg;
end $$;

create or replace function tests.raises(p_sql text, p_fragment text) returns void
language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm ilike '%' || p_fragment || '%' then
      raise notice 'ok : refus attendu (%)', p_fragment;
      return;
    end if;
    raise exception 'ÉCHEC : erreur inattendue (attendu « % ») : %', p_fragment, sqlerrm;
  end;
  raise exception 'ÉCHEC : aucune erreur levée (attendu « % ») pour : %', p_fragment, p_sql;
end $$;

create or replace function tests.login(p_uid uuid, p_email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_uid::text, false);
  perform set_config('request.jwt.claim.email', p_email, false);
  set role authenticated;
end $$;

-- Visiteur sans compte : l'identité est effacée (sinon auth.uid() resterait celle du test précédent).
create or replace function tests.anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', false);
  perform set_config('request.jwt.claim.email', '', false);
  set role anon;
end $$;
