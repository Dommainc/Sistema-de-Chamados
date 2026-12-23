-- =============================================================================
-- Testes: ícone e nome curto das categorias (migration 0016, docs/ui-ux.md).
-- Rodar com:  supabase test db
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

select has_column('public', 'categorias', 'nome_curto', 'Categoria tem nome curto');
select has_column('public', 'categorias', 'icone', 'Categoria tem ícone');

select is(
  (select count(*) from public.categorias where nome_curto is null),
  0::bigint, 'Seed define nome curto para todas as categorias'
);

select is(
  (select nome_curto from public.categorias where nome = 'Outros'),
  'Outros pedidos para a TI', 'Nome curto do mockup ("Outros pedidos para a TI")'
);

select throws_ok(
  $$ update public.categorias set icone = 'Ícone Inválido' where nome = 'Outros' $$,
  '23514', null, 'Ícone precisa ser nome lucide em kebab-case'
);

-- "E-mail / Outlook" e "Teams" unificados em "Microsoft" (seed, 2026-10-07).
select results_eq(
  $$ select nome from public.categorias where nome in ('Microsoft', 'E-mail / Outlook', 'Teams') $$,
  $$ values ('Microsoft'::text) $$,
  'Só existe a categoria Microsoft (E-mail / Outlook e Teams foram unificados)'
);
select is(
  (select f.tipo::text from public.campos_form f join public.categorias c on c.id = f.categoria_id
    where c.nome = 'Microsoft' and f.chave = 'programa'),
  'selecao',
  'Microsoft pergunta "Qual programa?"'
);

select is(
  (select f.opcoes from public.campos_form f join public.categorias c on c.id = f.categoria_id
    where c.nome = 'Infraestrutura' and f.chave = 'item'),
  '["Notebook","Carregador de notebook","Mouse","Monitor / Tela","Impressora / Scanner","Celular Corporativo","Internet","Roteador","Firewall","Câmeras","Ponto eletrônico"]'::jsonb,
  'Infraestrutura pergunta "O que é?" com os 11 itens (dono 2026-10-08 + relatório do Renato 2026-12-22)'
);
select is(
  (select f.opcoes from public.campos_form f join public.categorias c on c.id = f.categoria_id
    where c.nome = 'Solicitações de acesso e Permissões' and f.chave = 'sistema'),
  '["Sienge","Prevision","Construpoint","Construmanager","CVCRM","Suplos","Metadados","Aipim Tech","Serasa","BotMaker","Stuo","Nexxera","Kait","FastBuilt","TRC","Kairos","Docusign","Não se aplica"]'::jsonb,
  'Acessos e permissões pergunta "Qual sistema?" com 18 opções (sem Microsoft, Paytrack, Hinc e Quickin — relatório do Renato)'
);
select is(
  (select count(*) from public.categorias
    where nome not in ('Solicitações de acesso e Permissões', 'Infraestrutura', 'Microsoft', 'Outros')),
  0::bigint, 'Só os 4 assuntos da reorganização do dono (2026-10-08)'
);

select * from finish();
rollback;
