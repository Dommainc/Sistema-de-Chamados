-- =============================================================================
-- 0038 — A API (central_api) executa app.cores_validas.
--
-- Desde a 0037 (Configurações pela tela, ADR 0022) a API grava public.campos_form, e a constraint
-- campos_form_cores_validas (migration 0022) chama app.cores_validas. A função foi criada sem GRANT (os
-- defaults de execução foram revogados — migration 0009), então salvar as opções de "Qual sistema?" pelo
-- Painel falhava com "permission denied for function cores_validas" (CI vermelho desde 2026-11-09).
-- =============================================================================

grant execute on function app.cores_validas(jsonb, jsonb) to central_api;
