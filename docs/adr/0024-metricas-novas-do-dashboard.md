# ADR 0024 — Métricas novas do Dashboard

**Status:** aceito · **Data:** 2026-12-21 · **Complementa:** [ADR 0013](0013-dashboard-calculado-no-navegador.md)

## Contexto
O dono pediu para melhorar as métricas do Dashboard e incluir novas. Das dez opções apresentadas, escolheu seis
(2026-12-21): comparação com o período anterior, tempo típico, fila agora, entrada x saída por dia, números por
prioridade e qualidade da solução. Ficaram de fora: cartões clicáveis, horários de pico, notas de 1 a 5 e
"quem mais abre chamado".

## Decisão
O cálculo continua **puro e no navegador** (`apps/web/lib/metricas.ts`), igual para a versão simulada e a real,
sem migration e sem rota nova (ADR 0013). Nenhum dado novo é lido: tudo sai de chamados, histórico e avaliações.

| Número | Regra |
|---|---|
| Comparação (setas do Resumo) | Mesmos números no **período anterior**: 7 dias, 30 dias e datas → o mesmo nº de dias logo antes; "Este mês" → os mesmos dias do mês anterior; "Mês passado" → o mês inteiro antes. Verde = melhorou, vermelho = piorou, cinza = sem certo ou errado (abertos) |
| Tempo típico | **Mediana** dos mesmos tempos da média (até iniciar, até concluir) |
| Fila agora | Não encerrados de qualquer data, por situação, prioridade e **idade em dias corridos** (< 1, 1–3, 3–7, > 7), e o mais antigo |
| Abertos e concluídos por dia | `criado_em` e `concluido_em` em cada dia; o saldo diz se a fila cresceu ou diminuiu |
| Por prioridade | A prioridade **de hoje** do chamado: abertos e concluídos no período, tempos (média e típico) e % no prazo. "Crítica" só aparece se houver |
| Resolvidos sem transferência | Concluídos no período sem nenhum evento `transferido` |
| Voltaram | Abertos no período com `continuacao_de` ("O problema voltou") |
| Fechados sem resposta | Concluídos no período cujo último `concluido` tem `detalhe.motivo = sem_resposta_48h_uteis` (ADR 0019) |

- **Uma leitura só:** a tela chama `listarDadosMetricas(início do período anterior, fim do atual)` e calcula os dois
  períodos sobre os mesmos dados. O relatório Excel recebe só os chamados do período (`recortarDadosMetricas`,
  mesma regra da leitura).
- O Excel ganhou as linhas de tempo típico na aba "Resumo".

## Consequências
- A leitura do Dashboard dobra (dois períodos). Com o volume da DOMMA continua pequena; o limite de 1.000 linhas do
  Supabase é tratado pela busca em páginas (P-051).
- "Por prioridade" usa a prioridade atual: se a TI mudar a prioridade depois, o chamado conta na nova.
