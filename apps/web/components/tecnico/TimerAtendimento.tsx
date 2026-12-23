"use client";

import { Timer } from "lucide-react";
import { useEffect, useState } from "react";
import type { TemposDeAtendimento } from "@/lib/dados/tipos";
import { horasEmAtendimento, textoTimer, type PeriodoAtendimento } from "@/lib/tempoAtendimento";

export interface DadosTimer {
  periodos: PeriodoAtendimento[];
  expediente: TemposDeAtendimento["expediente"];
}

/** Relógio que anda sozinho enquanto o timer roda (a cada 30 s basta: o texto mostra minutos). */
function useAgora(rodando: boolean): Date {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    if (!rodando) return;
    const id = setInterval(() => setAgora(new Date()), 30_000);
    return () => clearInterval(id);
  }, [rodando]);
  return agora;
}

/**
 * Timer do chamado (relatório do Renato, "tipo o do Trello"): tempo em "Em atendimento", em horas úteis,
 * contado sozinho pelo histórico — para em Aguardando solicitante, Transferido, Concluído e Cancelado.
 * Sem períodos (nunca iniciado) não mostra nada.
 */
export function TimerAtendimento({
  dados,
  variante = "cartao",
}: {
  dados: DadosTimer;
  variante?: "cartao" | "cabecalho";
}) {
  const rodando = dados.periodos.some((p) => p.fim === null);
  const agora = useAgora(rodando);
  if (dados.periodos.length === 0) return null;
  const expediente = { ...dados.expediente, feriados: new Set(dados.expediente.feriados) };
  const horas = horasEmAtendimento(dados.periodos, agora, expediente);
  // Parado e sem nenhum minuto útil (ex.: iniciado e logo pausado fora do expediente): nada a mostrar.
  if (!rodando && horas < 1 / 60) return null;
  const texto = textoTimer(horas);
  const explicacao = `Tempo em atendimento: ${texto} (horas úteis${rodando ? ", contando agora" : ", parado"})`;
  if (variante === "cabecalho") {
    return (
      <span
        title={explicacao}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs ${
          rodando ? "border-texto font-semibold text-texto" : "border-borda text-texto-suave"
        }`}
      >
        <Timer aria-hidden="true" className="size-3.5" />
        <span className="sr-only">{explicacao}</span>
        <span aria-hidden="true">Em atendimento: {texto}</span>
      </span>
    );
  }
  return (
    <span
      title={explicacao}
      className={`flex items-center gap-1 ${rodando ? "font-semibold text-texto" : ""}`}
    >
      <Timer aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="sr-only">{explicacao}</span>
      <span aria-hidden="true">{texto}</span>
    </span>
  );
}
