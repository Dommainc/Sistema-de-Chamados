-- =============================================================================
-- 0040 — Aviso de prazo no Teams para o técnico responsável (relatório do Renato, 21/12/2026).
--
-- O tipo `prazo_proximo` estava previsto desde a 0008, mas nada o gerava: a TI só via o prazo no quadro.
-- Decisão do dono (2026-12-23): dois avisos por prazo, para o responsável, só no expediente:
--   prazo_proximo  → faltando 2 horas úteis ou menos;
--   prazo_vencido  → quando o prazo passa.
-- Em "Aguardando solicitante" o prazo está pausado (ADR 0021): não avisa. Cada aviso sai uma vez por valor
-- de prazo (payload.prazo): se a TI muda o prazo, ou a pausa o empurra, os avisos valem de novo.
-- Se o job atrasar e o prazo já tiver vencido, sai só o "venceu".
-- =============================================================================

create or replace function app.processar_avisos_de_prazo(p_agora timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer;
begin
  with alvo as (
    select c.id as chamado_id, c.responsavel_id, c.prazo_sla,
           case when c.prazo_sla <= p_agora then 'prazo_vencido' else 'prazo_proximo' end as tipo
    from public.chamados c
    where c.status in ('em_andamento', 'transferido')
      and c.responsavel_id is not null
      and c.prazo_sla is not null
      and (c.prazo_sla <= p_agora or app.adicionar_horas_uteis(p_agora, 2) >= c.prazo_sla)
  ),
  novos as (
    select a.*
    from alvo a
    where not exists (
      select 1 from public.notificacoes n
       where n.chamado_id = a.chamado_id
         and n.tipo = a.tipo
         and n.payload ->> 'prazo' = to_jsonb(a.prazo_sla) #>> '{}'
    )
  ),
  notif as (
    insert into public.notificacoes (chamado_id, destinatario_id, tipo, payload)
    select chamado_id, responsavel_id, tipo, jsonb_build_object('prazo', prazo_sla)
    from novos
    returning 1
  )
  select count(*) into v_total from notif;
  return v_total;
end;
$$;

comment on function app.processar_avisos_de_prazo(timestamptz) is
  'Avisa o responsável no Teams: 2 h úteis antes do prazo (prazo_proximo) e quando vence (prazo_vencido). '
  'Uma vez por valor de prazo; não avisa em aguardando_usuario (prazo pausado).';

revoke execute on function app.processar_avisos_de_prazo(timestamptz) from public;

-- O pg_cron (a cada 5 min) passa a rodar também os avisos de prazo; fora do expediente nada acontece.
create or replace function app.processar_inatividade_agendado()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not app.eh_horario_util(now()) then
    return 0;
  end if;
  return app.processar_inatividade(now()) + app.processar_avisos_de_prazo(now());
end;
$$;

revoke execute on function app.processar_inatividade_agendado() from public;

comment on column public.notificacoes.tipo is
  'Ex.: chamado_aberto, chamado_assumido, chamado_transferido, nova_mensagem, status_alterado, '
  'prazo_definido, aviso_inatividade, lembrete_resposta, prazo_proximo, prazo_vencido.';
