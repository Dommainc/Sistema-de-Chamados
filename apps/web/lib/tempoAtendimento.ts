// Timer do chamado (relatório do Renato: "rodar um timer, tipo o do Trello, para computar tempo por chamado").
// Decisão do dono (2026-12-23): automático, sem botão. Conta só o tempo em "Em atendimento", em horas úteis
// (expediente e feriados do Painel): para em "Aguardando solicitante" (prazo pausado — ADR 0021), em
// "Transferido" (até o técnico de destino iniciar) e quando o chamado é concluído ou cancelado.

import { horasUteisEntre, type ExpedienteConfig } from "@/lib/dominio/horario-util";

export interface PeriodoAtendimento {
  inicio: string;
  /** Nulo = ainda em atendimento (o timer está rodando). */
  fim: string | null;
}

/** Mudança de status do histórico (só o que o timer precisa; `de`/`para` como no banco). */
export interface Transicao {
  de: string | null;
  para: string | null;
  criadoEm: string;
}

/** Períodos em "Em atendimento" a partir das mudanças de status, em qualquer ordem. */
export function periodosEmAtendimento(transicoes: readonly Transicao[]): PeriodoAtendimento[] {
  const periodos: PeriodoAtendimento[] = [];
  let aberto: string | null = null;
  const ordenadas = [...transicoes]
    .filter((t) => t.para !== null && t.para !== t.de)
    .sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
  for (const t of ordenadas) {
    if (t.para === "em_andamento") {
      aberto ??= t.criadoEm;
    } else if (aberto !== null) {
      periodos.push({ inicio: aberto, fim: t.criadoEm });
      aberto = null;
    }
  }
  if (aberto !== null) periodos.push({ inicio: aberto, fim: null });
  return periodos;
}

/** Horas úteis em atendimento até `agora` (o período aberto conta até agora). */
export function horasEmAtendimento(
  periodos: readonly PeriodoAtendimento[],
  agora: Date,
  expediente: ExpedienteConfig,
): number {
  return periodos.reduce(
    (total, p) =>
      total + horasUteisEntre(new Date(p.inicio), p.fim ? new Date(p.fim) : agora, expediente),
    0,
  );
}

/** "0 min" · "45 min" · "3 h 10 min" · "26 h 05 min" (horas úteis, sem arredondar para cima). */
export function textoTimer(horas: number): string {
  const minutos = Math.floor(horas * 60 + 1e-9);
  if (minutos < 60) return `${minutos} min`;
  const resto = minutos % 60;
  return `${Math.floor(minutos / 60)} h${resto ? ` ${String(resto).padStart(2, "0")} min` : ""}`;
}
