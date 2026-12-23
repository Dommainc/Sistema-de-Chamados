-- =============================================================================
-- Testes: migration 0040 — aviso de prazo ao responsável (relatório do Renato). Datas fixas; expediente do
-- seed (seg–sex, 8h–20h). "Agora" = terça 06/10/2026, 10h em São Paulo.
-- Rodar com:  supabase test db
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('d2500001-0000-0000-0000-000000000001', 'sol.prazo@dommainc.com.br', '{"full_name":"Sol Prazo"}'),
  ('d2500003-0000-0000-0000-000000000003', 'ti.prazo@dommainc.com.br',  '{"full_name":"TI Prazo"}');
update public.profiles set papel = 'ti' where id = 'd2500003-0000-0000-0000-000000000003';

create temp table fx (nome text primary key, id bigint);
with c as (
  insert into public.chamados (titulo, categoria_id, solicitante_id)
  select v.titulo, (select id from public.categorias where nome = 'Outros'),
         'd2500001-0000-0000-0000-000000000001'
  from (values ('perto'), ('longe'), ('vencido'), ('pausado'), ('sexta')) v(titulo)
  returning id, titulo
) insert into fx select titulo, id from c;

update public.chamados
   set status = 'em_andamento', responsavel_id = 'd2500003-0000-0000-0000-000000000003'
 where id in (select id from fx);
update public.chamados c
   set prazo_sla = v.prazo::timestamptz
  from (values
    ('perto',   '2026-10-06 11:30-03'),  -- 1,5 h úteis
    ('longe',   '2026-10-06 15:00-03'),  -- 5 h úteis
    ('vencido', '2026-10-06 09:00-03'),  -- já passou
    ('pausado', '2026-10-06 10:30-03'),
    ('sexta',   '2026-10-09 09:00-03')   -- sexta: muito longe
  ) v(nome, prazo)
 where c.id = (select id from fx where nome = v.nome);
update public.chamados set status = 'aguardando_usuario' where id = (select id from fx where nome = 'pausado');

create temp view avisos as
select f.nome, n.tipo, n.destinatario_id::text as para
from public.notificacoes n join fx f on f.id = n.chamado_id
where n.tipo in ('prazo_proximo', 'prazo_vencido');

select is(app.processar_avisos_de_prazo('2026-10-06 10:00-03'), 2, 'Dois avisos: o perto e o vencido');
select results_eq(
  $$ select nome, tipo from avisos order by nome $$,
  $$ values ('perto'::text, 'prazo_proximo'::text), ('vencido', 'prazo_vencido') $$,
  'Faltando 2 h úteis ou menos → prazo_proximo; já passou → só prazo_vencido'
);
select is(
  (select distinct para from avisos), 'd2500003-0000-0000-0000-000000000003',
  'Quem recebe é o técnico responsável'
);
select is(
  (select count(*)::int from avisos where nome in ('longe', 'sexta', 'pausado')), 0,
  'Prazo longe ou pausado (Aguardando solicitante) não avisa'
);

select is(app.processar_avisos_de_prazo('2026-10-06 10:05-03'), 0, 'Rodar de novo não repete');

select app.processar_avisos_de_prazo('2026-10-06 11:31-03');
select is(
  (select count(*)::int from avisos where nome = 'perto' and tipo = 'prazo_vencido'), 1,
  'Quando o prazo passa, sai o "venceu"'
);

update public.chamados set prazo_sla = '2026-10-06 13:00-03' where id = (select id from fx where nome = 'vencido');
select app.processar_avisos_de_prazo('2026-10-06 11:31-03');
select is(
  (select count(*)::int from avisos where nome = 'vencido' and tipo = 'prazo_proximo'), 1,
  'Prazo novo (alterado pela TI): os avisos valem de novo'
);

-- Quinta 19h + 2 h úteis = sexta 9h (1 h na quinta até as 20h + 1 h na sexta a partir das 8h).
select app.processar_avisos_de_prazo('2026-10-08 19:00-03');
select is(
  (select count(*)::int from avisos where nome = 'sexta'), 1,
  'Quinta 19h: sexta 9h está a 2 h úteis → avisa'
);

select ok(
  not has_function_privilege('authenticated', 'app.processar_avisos_de_prazo(timestamptz)', 'execute'),
  'Só o banco (pg_cron) roda os avisos'
);

select * from finish();
rollback;
