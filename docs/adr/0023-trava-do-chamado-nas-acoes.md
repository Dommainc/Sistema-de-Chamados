# ADR 0023 — Trava da linha do chamado em toda ação que grava

**Status:** aceito · **Data:** 2026-12-21 · **Complementa:** [ADR 0002](0002-modelo-leitura-escrita.md) (lê como o
usuário, grava como `central_api`) e [ADR 0005](0005-status-simplificados.md) (máquina de estados)

## Contexto
A API lia o chamado sem travar a linha e o `update` não conferia o status de antes (P-052). Com dois técnicos
clicando em **Iniciar** ao mesmo tempo, os dois liam "Novo", o segundo esperava o primeiro gravar e gravava por
cima: virava responsável, o histórico ganhava dois "assumido" e o solicitante recebia dois avisos. O mesmo valia
para qualquer par de ações simultâneas (concluir × cancelar, prazo × conclusão, resposta do solicitante ×
rotina automática).

## Decisão
- Toda ação que grava (iniciar, transferir, concluir, cancelar, prazo, prioridade, avaliar e mensagem) chama
  `Repositorio.travar_chamado` **antes** de ler o chamado, na mesma transação:
  `select 1 from public.chamados where id = $1 for no key update`, como `central_api` (o papel `authenticated` não
  tem UPDATE em `chamados`, e a trava exige). Em seguida a leitura continua como o usuário (RLS).
- `for no key update` (e não `for update`): enfileira as ações no mesmo chamado sem segurar os inserts que só
  referenciam o chamado (histórico, mensagens, notificações).
- Quem chega depois espera e lê o chamado **já gravado**. Para Iniciar, a resposta é o erro novo
  `CHAMADO_JA_INICIADO` ("Outro técnico acabou de iniciar este chamado. Atualize a tela para ver quem está
  atendendo."). O clique duplo do próprio técnico devolve o chamado como está, sem novo histórico. As outras
  disputas já caem nas regras de sempre (`TRANSICAO_INVALIDA`, `CHAMADO_NAO_INICIADO`...).
- A rotina automática do banco (`app.processar_inatividade`) não muda: o `update` dela já repete o filtro de status,
  então, se a API concluiu ou cancelou antes, a linha é pulada; se a rotina gravou antes, a API lê o novo status.
- Sem migration.

## Consequências
- Ações no **mesmo** chamado ficam em fila (milissegundos); chamados diferentes não se afetam.
- Só um chamado é travado por transação, então não há risco de impasse (deadlock) entre ações da API.
- Teste de concorrência com duas transações de verdade: `apps/api/tests/integracao/test_concorrencia_banco.py`
  (job `banco` do CI).
