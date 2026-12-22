-- =============================================================================
-- Testes: migration 0038 — a API grava opções com cor (constraint campos_form_cores_validas).
-- Rodar com:  supabase test db
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);
grant central_api to current_user;  -- para assumir o papel da API (só nesta transação)
grant usage on schema extensions to central_api;

select ok(
  has_function_privilege('central_api', 'app.cores_validas(jsonb, jsonb)', 'execute'),
  'central_api executa app.cores_validas'
);
select ok(
  not has_function_privilege('authenticated', 'app.cores_validas(jsonb, jsonb)', 'execute'),
  'authenticated continua sem executar app.cores_validas'
);

set local role central_api;
select lives_ok(
  $$ update public.campos_form f
        set cores = f.cores
       from public.categorias c
      where c.id = f.categoria_id
        and c.nome = 'Solicitações de acesso e Permissões'
        and f.chave = 'sistema' $$,
  'A API regrava as cores das opções de "Qual sistema?"'
);

reset role;
select * from finish();
rollback;
