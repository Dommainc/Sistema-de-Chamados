import { describe, expect, it } from "vitest";
import type { ExpedienteConfig } from "@/lib/dominio/horario-util";
import { horasEmAtendimento, periodosEmAtendimento, textoTimer } from "./tempoAtendimento";

const EXPEDIENTE: ExpedienteConfig = { inicio: "08:00", fim: "20:00", feriados: new Set() };
const sp = (texto: string) => new Date(`${texto}-03:00`).toISOString();

describe("timer do chamado (tempo em atendimento)", () => {
  it("soma só o tempo em Em atendimento; pausa em Aguardando e para ao concluir", () => {
    const periodos = periodosEmAtendimento([
      { de: "pendente", para: "em_andamento", criadoEm: sp("2026-10-06T09:00:00") },
      { de: "em_andamento", para: "aguardando_usuario", criadoEm: sp("2026-10-06T11:00:00") },
      { de: "aguardando_usuario", para: "em_andamento", criadoEm: sp("2026-10-06T15:00:00") },
      { de: "em_andamento", para: "concluido", criadoEm: sp("2026-10-06T15:30:00") },
    ]);
    expect(periodos).toEqual([
      { inicio: sp("2026-10-06T09:00:00"), fim: sp("2026-10-06T11:00:00") },
      { inicio: sp("2026-10-06T15:00:00"), fim: sp("2026-10-06T15:30:00") },
    ]);
    expect(horasEmAtendimento(periodos, new Date(sp("2026-10-07T10:00:00")), EXPEDIENTE)).toBe(2.5);
  });

  it("período aberto conta até agora, só em horas úteis (a noite não conta)", () => {
    const periodos = periodosEmAtendimento([
      { de: "pendente", para: "em_andamento", criadoEm: sp("2026-10-06T19:00:00") },
    ]);
    expect(periodos).toEqual([{ inicio: sp("2026-10-06T19:00:00"), fim: null }]);
    // terça 19h → quarta 9h = 1 h + 1 h
    expect(horasEmAtendimento(periodos, new Date(sp("2026-10-07T09:00:00")), EXPEDIENTE)).toBe(2);
  });

  it("transferido para até o destino iniciar; eventos sem mudança de status não contam", () => {
    const periodos = periodosEmAtendimento([
      { de: "em_andamento", para: "transferido", criadoEm: sp("2026-10-06T10:00:00") },
      { de: "em_andamento", para: "em_andamento", criadoEm: sp("2026-10-06T09:30:00") },
      { de: "pendente", para: "em_andamento", criadoEm: sp("2026-10-06T09:00:00") },
      { de: null, para: null, criadoEm: sp("2026-10-06T09:45:00") },
      { de: "transferido", para: "em_andamento", criadoEm: sp("2026-10-06T14:00:00") },
    ]);
    expect(horasEmAtendimento(periodos, new Date(sp("2026-10-06T14:30:00")), EXPEDIENTE)).toBe(1.5);
  });

  it("texto do timer", () => {
    expect(textoTimer(0)).toBe("0 min");
    expect(textoTimer(0.75)).toBe("45 min");
    expect(textoTimer(3 + 10 / 60)).toBe("3 h 10 min");
    expect(textoTimer(26 + 5 / 60)).toBe("26 h 05 min");
    expect(textoTimer(2)).toBe("2 h");
  });
});
