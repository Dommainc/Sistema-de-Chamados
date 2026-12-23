-- =============================================================================
-- Testes: migration 0030 — mais sistemas, cada um com uma cor sem repetir.
-- Rodar com:  supabase test db
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

create temp view sistema as
select f.opcoes, f.cores
from public.campos_form f join public.categorias c on c.id = f.categoria_id
where c.nome = 'Solicitações de acesso e Permissões' and f.chave = 'sistema';

select is((select jsonb_array_length(opcoes) from sistema), 18, '18 opções no "Qual sistema?" (seed, relatório do Renato)');
select ok(
  (select cores from sistema) ?& (select array_agg(o) from sistema, jsonb_array_elements_text(opcoes) o),
  'Toda opção tem cor'
);
select ok(
  not exists (select 1 from sistema, jsonb_array_elements_text(opcoes) o
               where o in ('KickIn', 'Mapfry', 'ClickUp', 'AnyDesk', 'Microsoft', 'Paytrack', 'Hinc', 'Quickin')),
  'Saíram Mapfry, ClickUp, AnyDesk, KickIn (0036) e Microsoft, Paytrack, Hinc, Quickin (relatório do Renato)'
);
select is(
  (select count(distinct value) from sistema, jsonb_each_text(cores)),
  (select count(*) from sistema, jsonb_each_text(cores)),
  'Nenhuma cor repetida'
);
select is((select cores ->> 'Sienge' from sistema), 'vermelho', 'Sienge mantém o vermelho');
select is((select cores ->> 'Nexxera' from sistema), 'verde-agua', 'Nexxera mantém a cor');
select throws_ok(
  $$ update public.campos_form set cores = cores || '{"Sienge":"fucsia"}'::jsonb
      where chave = 'sistema' $$,
  '23514', null, 'Cor fora da paleta é recusada'
);

select * from finish();
rollback;
