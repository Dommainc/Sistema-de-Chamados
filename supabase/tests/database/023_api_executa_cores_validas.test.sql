-- =============================================================================
-- Testes: migration 0038 — a API (central_api) grava opções e cores pelo Painel.
-- Rodar com:  supabase test db
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);
grant central_api to current_user;                -- para assumir o papel da API (só nesta transação)
-- As funções do pgTAP ficam em "extensions"; o central_api precisa enxergá-las durante o teste.
grant usage on schema extensions to central_api;

select ok(
  has_function_privilege('central_api', 'app.cores_validas(jsonb, jsonb)', 'execute'),
  'A API pode conferir as cores das opções'
);
select ok(
  not has_function_privilege('authenticated', 'app.cores_validas(jsonb, jsonb)', 'execute'),
  'Usuário logado continua sem executar a função direto'
);
select ok(
  not has_function_privilege('anon', 'app.cores_validas(jsonb, jsonb)', 'execute'),
  'Visitante continua sem executar a função'
);

select ok(
  exists (select 1 from public.campos_form where chave = 'sistema' and cores ? 'Sienge'),
  'O "Qual sistema?" tem o Sienge com cor (base do teste)'
);

-- ------------------------------------------------------------------- central_api
set local role central_api;

select lives_ok(
  $$ update public.campos_form
        set opcoes = (opcoes - 'Sienge') || '["Sienge ERP"]'::jsonb,
            cores  = (cores  - 'Sienge') || '{"Sienge ERP":"vermelho"}'::jsonb
      where chave = 'sistema' and opcoes ? 'Sienge' $$,
  'A API renomeia uma opção com cor (Sienge)'
);
select throws_ok(
  $$ update public.campos_form
        set cores = cores || '{"Sienge ERP":"cor-que-nao-existe"}'::jsonb
      where chave = 'sistema' and opcoes ? 'Sienge ERP' $$,
  '23514', null, 'Cor fora da paleta continua recusada'
);

reset role;
select * from finish();
rollback;
