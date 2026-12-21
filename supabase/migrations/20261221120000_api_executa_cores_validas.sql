-- =============================================================================
-- 0038 — A API pode conferir as cores das opções (correção do Painel, 2026-12-21)
--
-- A regra campos_form_cores_validas (migration 0022) chama app.cores_validas a cada gravação em
-- campos_form. A função foi criada depois de "revoke execute on functions from public" (0015), então
-- ninguém além do dono podia executá-la. Enquanto opções só mudavam por migration, não fazia
-- diferença; com o Painel (0037, ADR 0022), quem grava é a central_api e a gravação falhava com
-- "permission denied for function cores_validas": a TI não conseguia mudar opções nem cores.
--
-- Só a central_api recebe EXECUTE (é ela que grava em campos_form). A função é imutável, não lê
-- tabelas e só devolve verdadeiro/falso.
-- =============================================================================

grant execute on function app.cores_validas(jsonb, jsonb) to central_api;
