// @vitest-environment node
//
// Volume acima do limite do Supabase (P-051): o PostgREST devolve no máximo `max_rows` (1.000) linhas por consulta,
// sem avisar. Aqui a camada `real` conversa com um PostgREST de mentira que corta como o de verdade — e recusa
// endereço comprido demais — e os números do Dashboard e da tela de Avaliações têm de bater com 2.500 chamados.

import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { DadosMetricas } from "@/lib/dados/tipos";
import { calcularMetricas } from "@/lib/metricas";
import { criarFonteReal } from "./index";
import { LINHAS_POR_PAGINA } from "./leitura";
import {
  avaliacaoDaLinha,
  chamadoDaLinha,
  eventoDaLinha,
  type LinhaAvaliacao,
  type LinhaChamado,
  type LinhaHistorico,
  type LinhaPerfilPublico,
} from "./mapear";

const MAX_ROWS = 1000; // supabase/config.toml ([api] max_rows) e o padrão do Supabase hospedado
const MAX_URL = 8000; // acima disso o proxy recusa (414)
const TOTAL = 2500;
const TECNICO = "00000000-0000-0000-0000-00000000000a";
const ANA = "00000000-0000-0000-0000-00000000000b";

type Linha = Record<string, unknown>;

function hora(n: number): string {
  return new Date(Date.UTC(2026, 2, 2, 11) + n * 60_000).toISOString();
}

function montarBanco(): Record<string, Linha[]> {
  const chamados: LinhaChamado[] = [];
  const historico: LinhaHistorico[] = [];
  const avaliacoes: LinhaAvaliacao[] = [];
  for (let id = 1; id <= TOTAL; id++) {
    const concluido = id % 2 === 0;
    chamados.push({
      id,
      titulo: `Chamado de volume ${id}`,
      categoria_id: 1,
      solicitante_id: ANA,
      responsavel_id: TECNICO,
      status: concluido ? "concluido" : "em_andamento",
      prioridade: "media",
      respostas_form: {},
      prazo_sla: null,
      criado_em: hora(id),
      atualizado_em: hora(id + 30),
      concluido_em: concluido ? hora(id + 30) : null,
      cancelado_em: null,
      motivo_cancelamento: null,
      sla_pausado_em: null,
    });
    historico.push(
      { id: id * 3 - 2, chamado_id: id, autor_id: ANA, acao: "criado", de: null, para: "pendente", detalhe: {}, publico: true, criado_em: hora(id) }, // prettier-ignore
      { id: id * 3 - 1, chamado_id: id, autor_id: TECNICO, acao: "assumido", de: "pendente", para: "em_andamento", detalhe: {}, publico: true, criado_em: hora(id + 10) }, // prettier-ignore
    );
    if (concluido) {
      historico.push({ id: id * 3, chamado_id: id, autor_id: TECNICO, acao: "concluido", de: "em_andamento", para: "concluido", detalhe: {}, publico: true, criado_em: hora(id + 30) }); // prettier-ignore
      avaliacoes.push({ chamado_id: id, avaliador_id: ANA, nota: (id % 5) + 1, comentario: "ok", criado_em: hora(id + 40) }); // prettier-ignore
    }
  }
  const perfis: LinhaPerfilPublico[] = [
    { id: TECNICO, nome: "Rafael Lima", departamento: "TI", papel: "ti" },
    { id: ANA, nome: "Ana Souza", departamento: null, papel: "solicitante" },
  ];
  return {
    chamados: chamados as unknown as Linha[],
    chamados_quadro: chamados.map((c) => ({ ...c, transferido_por: null, nao_lidas: 1 })),
    historico: historico as unknown as Linha[],
    avaliacoes: avaliacoes as unknown as Linha[],
    perfis_publicos: perfis as unknown as Linha[],
    configuracoes: [],
    feriados: [],
  };
}

/**
 * PostgREST de mentira: entende `select`, `offset`/`limit` (o `.range` do supabase-js), `Prefer: count=exact` e os
 * filtros simples `eq.`, `in.(...)` e `not.in.(...)` e `order`; o resto (`or`, `lt`, `gt`, `is`) deixa passar — os dados do
 * teste já cabem no período. Corta em MAX_ROWS como o de verdade e conta quantas consultas recebeu.
 */
function postgrestDeMentira(banco: Record<string, Linha[]>) {
  const pedidos: string[] = [];
  const fetchFalso = async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(entrada instanceof Request ? entrada.url : entrada));
    pedidos.push(url.toString());
    if (url.toString().length > MAX_URL) return new Response("URI Too Long", { status: 414 });
    const tabela = url.pathname.split("/").pop() ?? "";
    let linhas = [...(banco[tabela] ?? [])];
    for (const [coluna, valor] of url.searchParams) {
      if (["select", "order", "offset", "limit", "or", "and"].includes(coluna)) continue;
      const lista = /^(not\.)?in\.\((.*)\)$/.exec(valor);
      if (lista) {
        const valores = new Set(lista[2].split(",").map((v) => v.replace(/^"|"$/g, "")));
        linhas = linhas.filter((l) => valores.has(String(l[coluna])) !== Boolean(lista[1]));
      } else if (valor.startsWith("eq.")) {
        linhas = linhas.filter((l) => String(l[coluna]) === valor.slice(3));
      }
    }
    const ordem = (url.searchParams.get("order") ?? "").split(",").filter(Boolean);
    linhas.sort((a, b) => {
      for (const termo of ordem) {
        const [coluna, sentido] = termo.split(".");
        const [x, y] = [a[coluna], b[coluna]] as [string | number, string | number];
        const comp = x < y ? -1 : x > y ? 1 : 0;
        if (comp) return sentido === "desc" ? -comp : comp;
      }
      return 0;
    });
    const total = linhas.length;
    const offset = Number(url.searchParams.get("offset") ?? 0);
    const limite = Math.min(Number(url.searchParams.get("limit") ?? MAX_ROWS), MAX_ROWS);
    const pagina = linhas.slice(offset, offset + limite);
    const cabecalhos = new Headers(init?.headers);
    const contar = (cabecalhos.get("Prefer") ?? "").includes("count=exact");
    const faixa = pagina.length ? `${offset}-${offset + pagina.length - 1}` : "*";
    return new Response(JSON.stringify(pagina), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Range": `${faixa}/${contar ? total : "*"}`,
      },
    });
  };
  return { fetchFalso, pedidos };
}

function fonteComVolume() {
  const banco = montarBanco();
  const { fetchFalso, pedidos } = postgrestDeMentira(banco);
  const supabase = createClient("http://supabase.teste", "anon", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: fetchFalso },
  });
  const fonte = criarFonteReal({ id: TECNICO, nome: "Rafael Lima", papel: "ti" }, supabase);
  return { banco, fonte, pedidos };
}

describe("camada real com mais linhas do que o limite do Supabase", () => {
  it("a página da camada é o próprio limite do Supabase", () => {
    expect(LINHAS_POR_PAGINA).toBe(MAX_ROWS);
  });

  it("Dashboard: traz todos os chamados, eventos e avaliações e os números batem", async () => {
    const { banco, fonte, pedidos } = fonteComVolume();
    const dados = await fonte.listarDadosMetricas(
      "2026-03-01T03:00:00.000Z",
      "2026-04-01T03:00:00.000Z",
    );
    expect(dados.chamados).toHaveLength(TOTAL);
    expect(new Set(dados.chamados.map((c) => c.id)).size).toBe(TOTAL);
    expect(dados.historico).toHaveLength(banco.historico.length);
    expect(dados.avaliacoes).toHaveLength(TOTAL / 2);
    expect(pedidos.every((p) => p.length <= MAX_URL)).toBe(true);

    // Os números calculados com o que veio pela camada são os mesmos de quem visse o banco inteiro.
    const calcular = (d: Pick<DadosMetricas, "chamados" | "historico" | "avaliacoes">) =>
      calcularMetricas({
        ...d,
        perfis: [],
        categorias: [],
        periodo: {
          inicio: new Date("2026-03-01T03:00:00Z"),
          fim: new Date("2026-04-01T03:00:00Z"),
        },
        agora: new Date("2026-04-02T12:00:00Z"),
        expediente: { ...dados.expediente, feriados: new Set(dados.expediente.feriados) },
      });
    const metricas = calcular(dados);
    expect(metricas).toEqual(
      calcular({
        chamados: (banco.chamados as unknown as LinhaChamado[]).map(chamadoDaLinha),
        historico: (banco.historico as unknown as LinhaHistorico[]).map(eventoDaLinha),
        avaliacoes: (banco.avaliacoes as unknown as LinhaAvaliacao[]).map(avaliacaoDaLinha),
      }),
    );
    expect(metricas.resumo.abertosNoPeriodo).toBe(TOTAL);
    expect(metricas.resumo.concluidosNoPeriodo).toBe(TOTAL / 2);
    expect(metricas.resumo.satisfacao.avaliacoes).toBe(TOTAL / 2);
  });

  it("tela de Avaliações: todas as avaliações e todos os encerrados (para achar o técnico)", async () => {
    const { fonte } = fonteComVolume();
    const avaliacoes = await fonte.listarAvaliacoes();
    expect(avaliacoes).toHaveLength(TOTAL / 2);
    // Mais recente primeiro, como a tela espera.
    expect(avaliacoes[0].criadoEm >= avaliacoes[avaliacoes.length - 1].criadoEm).toBe(true);
    const encerrados = await fonte.listarChamados({ escopo: "todos", encerrados: true });
    expect(encerrados).toHaveLength(TOTAL / 2);
    expect(encerrados.every((c) => c.status === "concluido")).toBe(true);
    expect(new Set(encerrados.map((c) => c.id)).size).toBe(TOTAL / 2);
  });

  it("listas de apoio também passam do limite: quadro e não lidas", async () => {
    const { fonte } = fonteComVolume();
    expect(await fonte.listarQuadro()).toHaveLength(TOTAL);
    expect(Object.keys(await fonte.contarNaoLidas())).toHaveLength(TOTAL);
  });
});
