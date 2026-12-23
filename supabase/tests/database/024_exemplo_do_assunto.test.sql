-- =============================================================================
-- Testes: migration 0039 — exemplo do campo "Assunto" por assunto (relatório do Renato).
-- Rodar com:  supabase test db
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);
grant central_api to current_user;  -- para assumir o papel da API (só nesta transação)
grant usage on schema extensions to central_api;

select has_column('public', 'categorias', 'exemplo_assunto', 'Assunto tem exemplo do campo "Assunto"');
select is(
  (select exemplo_assunto from public.categorias where nome = 'Solicitações de acesso e Permissões'),
  'Liberar acesso ao módulo Financeiro do Sienge',
  'Acessos e Permissões tem exemplo de acesso (não mais o da impressora)'
);
select is(
  (select count(*)::int from public.categorias where exemplo_assunto is null),
  0, 'Os assuntos do seed nascem com exemplo'
);
select throws_ok(
  $$ update public.categorias set exemplo_assunto = repeat('x', 101) where nome = 'Outros' $$,
  '23514', null, 'Exemplo com mais de 100 caracteres é recusado'
);

set local role central_api;
select lives_ok(
  $$ update public.categorias set exemplo_assunto = 'Trocar o toner' where nome = 'Infraestrutura' $$,
  'A API (Painel) edita o exemplo'
);

reset role;
select * from finish();
rollback;
