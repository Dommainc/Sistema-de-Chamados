-- =============================================================================
-- Volume acima do limite do Supabase (P-051) — SÓ no CI (job `banco`, banco local e descartável).
--
-- O PostgREST devolve no máximo `max_rows` (1.000) linhas por consulta. Aqui entram 1.100 chamados da Ana em
-- março de 2020 (longe dos chamados que os outros testes criam agora), cada um com 2 eventos no histórico
-- (2.200). O teste "volume acima do limite" de apps/web/lib/dados/real/integracao.test.ts confere que o
-- Dashboard e as listas trazem tudo pela camada `real`.
-- Roda como `postgres` (dono das tabelas), como um seed: não passa pela API.
-- =============================================================================

\set ON_ERROR_STOP on

begin;

with ana as (
  select id from public.profiles where email = 'ana@teste.local'
),
categoria as (
  select id from public.categorias where ativo order by id limit 1
),
novos as (
  insert into public.chamados (titulo, categoria_id, solicitante_id, criado_em)
  select format('Volume acima do limite %s', n),
         (select id from categoria),
         (select id from ana),
         timestamptz '2020-03-02 12:00:00+00' + n * interval '10 minutes'
    from generate_series(1, 1100) as n
  returning id, solicitante_id, criado_em
)
insert into public.historico (chamado_id, autor_id, acao, de, para, publico, criado_em)
select id, solicitante_id, 'criado', null, 'pendente', true, criado_em from novos
union all
select id, null, 'prioridade_alterada', 'media', 'media', false, criado_em + interval '1 minute' from novos;

commit;

select count(*) as chamados_de_volume
  from public.chamados where titulo like 'Volume acima do limite %';
