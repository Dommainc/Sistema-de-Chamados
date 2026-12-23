import { describe, expect, it } from "vitest";
import type { Chamado, StatusChamado } from "@/lib/dominio/tipos";
import {
  acaoDoArraste,
  colunaDoStatus,
  ehNovo,
  filtrarChamados,
  montarQuadro,
  ordenarNovos,
  ordenarTransferidos,
  type FiltrosQuadro,
} from "./quadro";

const agora = new Date("2026-10-06T15:00:00Z");
const daqui = (min: number) => new Date(agora.getTime() + min * 60_000).toISOString();

function chamado(
  id: number,
  status: StatusChamado,
  prazoEm: number,
  responsavelId: string | null = null,
  categoriaId = 1,
): Chamado {
  return {
    id,
    titulo: `Chamado ${id}`,
    categoriaId,
    solicitanteId: "sol",
    responsavelId,
    status,
    prioridade: "media",
    respostasForm: {},
    prazoSla: daqui(prazoEm),
    criadoEm: daqui(-120),
    atualizadoEm: daqui(-60),
    concluidoEm: null,
    canceladoEm: null,
    motivoCancelamento: null,
  };
}

const TODOS: FiltrosQuadro = {
  responsavel: "todos",
  soMeus: false,
  categoriaId: null,
  sistema: null,
  prioridade: null,
  status: null,
  busca: "",
};

describe("colunas", () => {
  it("pendente e transferido vão para Novos; concluído e cancelado têm coluna própria", () => {
    expect(colunaDoStatus("pendente")).toBe("novos");
    expect(colunaDoStatus("transferido")).toBe("transferidos");
    expect(colunaDoStatus("em_andamento")).toBe("em_atendimento");
    expect(colunaDoStatus("aguardando_usuario")).toBe("aguardando");
    expect(colunaDoStatus("concluido")).toBe("concluidos");
    expect(colunaDoStatus("cancelado")).toBe("cancelados");
  });

  it("monta as colunas com o prazo mais próximo primeiro", () => {
    const quadro = montarQuadro(
      [
        chamado(1, "pendente", 300),
        chamado(2, "pendente", -30),
        chamado(3, "em_andamento", 60, "tec"),
        { ...chamado(4, "concluido", 10, "tec"), concluidoEm: daqui(-60) },
        { ...chamado(5, "concluido", 10, "tec"), concluidoEm: daqui(-10) },
        { ...chamado(6, "concluido", 10, "tec"), concluidoEm: daqui(-8 * 24 * 60) },
        { ...chamado(7, "cancelado", 10, "tec"), canceladoEm: daqui(-5) },
        { ...chamado(8, "cancelado", 10, "tec"), canceladoEm: daqui(-9 * 24 * 60) },
      ],
      agora,
    );
    expect(quadro.novos.map((c) => c.id)).toEqual([2, 1]);
    expect(quadro.em_atendimento.map((c) => c.id)).toEqual([3]);
    expect(quadro.aguardando).toEqual([]);
    // Concluídos: só os dos últimos 7 dias, mais recente primeiro.
    expect(quadro.concluidos.map((c) => c.id)).toEqual([5, 4]);
    expect(quadro.cancelados.map((c) => c.id)).toEqual([7]);
  });
});

describe("filtros", () => {
  const lista = [
    chamado(1, "pendente", -10),
    chamado(2, "em_andamento", 30, "eu", 2),
    chamado(3, "em_andamento", 600, "outro"),
    chamado(4, "transferido", 600, "eu"),
  ];

  it("Só os meus = responsável sou eu (inclui transferido para mim)", () => {
    expect(filtrarChamados(lista, { ...TODOS, soMeus: true }, "eu").map((c) => c.id)).toEqual([
      2, 4,
    ]);
  });

  it("Sem responsável", () => {
    expect(
      filtrarChamados(lista, { ...TODOS, responsavel: "sem_responsavel" }, "eu").map((c) => c.id),
    ).toEqual([1]);
  });

  it("por categoria", () => {
    expect(filtrarChamados(lista, { ...TODOS, categoriaId: 2 }, "eu").map((c) => c.id)).toEqual([
      2,
    ]);
  });

  it("por status: só a coluna escolhida", () => {
    expect(
      filtrarChamados(lista, { ...TODOS, status: "em_atendimento" }, "eu").map((c) => c.id),
    ).toEqual([2, 3]);
    expect(filtrarChamados(lista, { ...TODOS, status: "novos" }, "eu").map((c) => c.id)).toEqual([
      1,
    ]);
  });

  it("por prioridade: inclusive os Novos (ADR 0020: prioridade já na triagem)", () => {
    const comPrioridade = [
      { ...chamado(1, "pendente", 60), prioridade: "alta" as const },
      { ...chamado(2, "em_andamento", 60, "eu"), prioridade: "alta" as const },
      { ...chamado(3, "em_andamento", 60, "eu"), prioridade: "baixa" as const },
    ];
    expect(
      filtrarChamados(comPrioridade, { ...TODOS, prioridade: "alta" }, "eu").map((c) => c.id),
    ).toEqual([1, 2]);
  });

  it('por sistema (resposta de "Qual sistema?")', () => {
    const comSistema = [
      { ...chamado(1, "pendente", 60), respostasForm: { sistema: "Sienge" } },
      { ...chamado(2, "pendente", 60), respostasForm: { sistema: "CVCRM" } },
      chamado(3, "pendente", 60),
    ];
    expect(
      filtrarChamados(comSistema, { ...TODOS, sistema: "Sienge" }, "eu").map((c) => c.id),
    ).toEqual([1]);
    expect(filtrarChamados(comSistema, TODOS, "eu")).toHaveLength(3);
  });
});

describe("busca", () => {
  it("acha pelo nome do solicitante também", () => {
    const lista = [
      chamado(1, "pendente", 60),
      { ...chamado(2, "pendente", 60), solicitanteId: "paula" },
    ];
    const nomeDe = (id: string) => (id === "paula" ? "Paula Menezes" : "Ana Souza");
    expect(
      filtrarChamados(lista, { ...TODOS, busca: "paula" }, "eu", nomeDe).map((c) => c.id),
    ).toEqual([2]);
  });

  it("filtra pelo título, sem ligar para acentos e maiúsculas", () => {
    const lista = [
      { ...chamado(1, "pendente", 60), titulo: "Impressora não imprime" },
      { ...chamado(2, "pendente", 60), titulo: "VPN caiu" },
    ];
    expect(filtrarChamados(lista, { ...TODOS, busca: "IMPRESSAO" }, "eu").map((c) => c.id)).toEqual(
      [],
    );
    expect(filtrarChamados(lista, { ...TODOS, busca: "imprime" }, "eu").map((c) => c.id)).toEqual([
      1,
    ]);
    expect(filtrarChamados(lista, { ...TODOS, busca: "vpn" }, "eu").map((c) => c.id)).toEqual([2]);
  });
});

describe("ordem das colunas Novos e Transferidos", () => {
  it("Novos: vencidos primeiro, depois pelo prazo", () => {
    const ordem = ordenarNovos(
      [chamado(1, "pendente", 30), chamado(3, "pendente", -10), chamado(5, "pendente", 10)],
      agora,
    ).map((c) => c.id);
    expect(ordem).toEqual([3, 5, 1]);
  });

  it("prioridade alta sobe para o topo, antes até dos vencidos", () => {
    const ordem = ordenarNovos(
      [chamado(3, "pendente", -10), { ...chamado(7, "pendente", 500), prioridade: "alta" }],
      agora,
    ).map((c) => c.id);
    expect(ordem).toEqual([7, 3]);
  });

  it("Transferidos: os que vieram para mim primeiro", () => {
    const ordem = ordenarTransferidos(
      [chamado(2, "transferido", 20, "outro"), chamado(4, "transferido", 900, "eu")],
      "eu",
    ).map((c) => c.id);
    expect(ordem).toEqual([4, 2]);
  });
});

describe("arrastar entre colunas", () => {
  it("só os movimentos da máquina de estados valem", () => {
    expect(acaoDoArraste("novos", "em_atendimento")).toBe("assumir");
    // ADR 0014: aguardando usuário é só automático; devolver à fila saiu.
    expect(acaoDoArraste("em_atendimento", "aguardando")).toBeNull();
    expect(acaoDoArraste("aguardando", "em_atendimento")).toBeNull();
    expect(acaoDoArraste("novos", "aguardando")).toBeNull();
    expect(acaoDoArraste("transferidos", "em_atendimento")).toBe("assumir");
    expect(acaoDoArraste("em_atendimento", "transferidos")).toBe("transferir");
    expect(acaoDoArraste("transferidos", "novos")).toBeNull();
    expect(acaoDoArraste("novos", "transferidos")).toBeNull();
    expect(acaoDoArraste("em_atendimento", "novos")).toBeNull();
    expect(acaoDoArraste("novos", "novos")).toBeNull();
    expect(acaoDoArraste("em_atendimento", "concluidos")).toBe("concluir");
    expect(acaoDoArraste("aguardando", "concluidos")).toBe("concluir");
    expect(acaoDoArraste("novos", "concluidos")).toBeNull();
    expect(acaoDoArraste("concluidos", "em_atendimento")).toBeNull();
    expect(acaoDoArraste("novos", "cancelados")).toBe("cancelar");
    expect(acaoDoArraste("aguardando", "cancelados")).toBe("cancelar");
    expect(acaoDoArraste("cancelados", "novos")).toBeNull();
    expect(acaoDoArraste("concluidos", "cancelados")).toBeNull();
  });
});

describe("selo NOVO", () => {
  it("nas primeiras 24 horas depois de aberto", () => {
    expect(ehNovo({ ...chamado(1, "pendente", 60), criadoEm: daqui(-3) }, agora)).toBe(true);
    expect(ehNovo({ ...chamado(1, "pendente", 60), criadoEm: daqui(-23 * 60) }, agora)).toBe(true);
    expect(ehNovo({ ...chamado(1, "pendente", 60), criadoEm: daqui(-25 * 60) }, agora)).toBe(false);
  });
});
