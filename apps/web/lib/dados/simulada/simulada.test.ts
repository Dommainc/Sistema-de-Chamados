import { beforeEach, describe, expect, it } from "vitest";
import { ErroApp } from "@/lib/erros/catalogo";
import { _reiniciarParaTestes, estadoInicial, gravarEstado } from "./armazenamento";
import { CAMPOS_FORM, CATEGORIAS } from "./exemplos";
import { criarFonteSimulada } from "./index";
import { USUARIOS_SIMULADOS } from "./usuarios";

const [ANA, BRUNO, TECNICO] = USUARIOS_SIMULADOS;

beforeEach(() => {
  localStorage.clear();
  _reiniciarParaTestes();
  gravarEstado(estadoInicial(new Date("2026-10-06T15:00:00Z")));
});

describe("dados de exemplo", () => {
  it("toda categoria tem nome curto e ícone (docs/ui-ux.md)", () => {
    for (const c of CATEGORIAS) {
      expect(c.nomeCurto.length).toBeGreaterThan(1);
      expect(c.icone).toMatch(/^[a-z][a-z0-9-]+$/);
    }
  });

  it("têm os 4 assuntos do seed, todos com campo descrição (reorganização do dono, 2026-10-08)", () => {
    expect(CATEGORIAS.map((c) => c.nomeCurto)).toEqual([
      "Solicitações de acesso e Permissões",
      "Infraestrutura",
      "Microsoft",
      "Outros pedidos para a TI",
    ]);
    const comDescricao = new Set(
      CAMPOS_FORM.filter((c) => c.chave === "descricao").map((c) => c.categoriaId),
    );
    expect(comDescricao.size).toBe(4);
  });

  it('Infraestrutura pergunta "O que é?" e "Onde fica?"', () => {
    const infra = CATEGORIAS.find((c) => c.nome === "Infraestrutura")!;
    const campos = CAMPOS_FORM.filter((c) => c.categoriaId === infra.id && c.chave !== "descricao");
    expect(campos.map((c) => [c.chave, c.label])).toEqual([
      ["item", "O que é?"],
      ["local", "Onde fica?"],
    ]);
    // Relatório do Renato (2026-12-22): 6 itens novos.
    expect(campos[0].opcoes).toEqual([
      "Notebook",
      "Carregador de notebook",
      "Mouse",
      "Monitor / Tela",
      "Impressora / Scanner",
      "Celular Corporativo",
      "Internet",
      "Roteador",
      "Firewall",
      "Câmeras",
      "Ponto eletrônico",
    ]);
  });

  it("Qual sistema? sem Microsoft, Paytrack, Hinc e Quickin; cada assunto com o seu exemplo", () => {
    const sistema = CAMPOS_FORM.find((c) => c.chave === "sistema")!;
    expect(sistema.opcoes).toHaveLength(18);
    for (const saiu of ["Microsoft", "Paytrack", "Hinc", "Quickin"]) {
      expect(sistema.opcoes).not.toContain(saiu);
    }
    expect(Object.keys(sistema.cores).sort()).toEqual([...sistema.opcoes].sort());
    expect(CATEGORIAS.find((c) => c.nome.startsWith("Solicitações"))?.exemploAssunto).toBe(
      "Liberar acesso ao módulo Financeiro do Sienge",
    );
    expect(CATEGORIAS.every((c) => c.exemploAssunto)).toBe(true);
  });

  it("sistemas vêm com a cor do campo (campos_form.cores), todos com cor da paleta", async () => {
    const sistemas = await criarFonteSimulada(ANA.id).listarSistemas();
    expect(sistemas.map((s) => s.nome)).toContain("Sienge");
    expect(sistemas.find((s) => s.nome === "Sienge")?.cor).toBe("vermelho");
    expect(sistemas.every((s) => s.cor !== null)).toBe(true);
  });

  it("respostas prontas: só a TI recebe (RLS)", async () => {
    expect(await criarFonteSimulada(TECNICO.id).listarRespostasProntas()).toHaveLength(14);
    expect(await criarFonteSimulada(ANA.id).listarRespostasProntas()).toEqual([]);
  });

  it("histórico antigo do Dashboard: #1–#29 encerrados, fora das colunas de 7 dias do quadro", async () => {
    const todos = await criarFonteSimulada(TECNICO.id).listarChamados({ escopo: "todos" });
    const antigos = todos.filter((c) => c.id < 30);
    expect(antigos).toHaveLength(29);
    const limite = Date.now() - 8 * 86_400_000;
    for (const c of antigos) {
      expect(["concluido", "cancelado"]).toContain(c.status);
      expect(new Date(c.concluidoEm ?? c.canceladoEm!).getTime()).toBeLessThan(limite);
    }
  });

  it("chamados com responsável seguem as regras do banco (ADR 0005)", async () => {
    const todos = await criarFonteSimulada(TECNICO.id).listarChamados({ escopo: "todos" });
    for (const c of todos) {
      if (c.status === "pendente") expect(c.responsavelId).toBeNull();
      if (["em_andamento", "aguardando_usuario", "transferido"].includes(c.status)) {
        expect(c.responsavelId).not.toBeNull();
      }
    }
  });
});

describe("visibilidade (equivalente ao RLS)", () => {
  it("solicitante só vê os próprios chamados, em qualquer escopo", async () => {
    const fonte = criarFonteSimulada(ANA.id);
    for (const escopo of ["meus", "fila", "meus_atendimentos", "todos"] as const) {
      const lista = await fonte.listarChamados({ escopo });
      expect(lista.length).toBeGreaterThan(0);
      expect(lista.every((c) => c.solicitanteId === ANA.id)).toBe(true);
    }
  });

  it("TI vê todos os chamados", async () => {
    const todos = await criarFonteSimulada(TECNICO.id).listarChamados({ escopo: "todos" });
    const solicitantes = new Set(todos.map((c) => c.solicitanteId));
    expect(solicitantes.has(ANA.id)).toBe(true);
    expect(solicitantes.has(BRUNO.id)).toBe(true);
    expect(solicitantes.size).toBeGreaterThan(2);
  });

  it("fila da TI = só pendentes", async () => {
    const fila = await criarFonteSimulada(TECNICO.id).listarChamados({ escopo: "fila" });
    expect(fila.length).toBeGreaterThan(0);
    expect(fila.every((c) => c.status === "pendente")).toBe(true);
  });

  it("solicitante recebe SEM_PERMISSAO para chamado de outro e para número inexistente", async () => {
    const doBruno = (await criarFonteSimulada(BRUNO.id).listarChamados({ escopo: "meus" }))[0];
    const fonteAna = criarFonteSimulada(ANA.id);
    await expect(fonteAna.obterChamado(doBruno.id)).rejects.toMatchObject({
      codigo: "SEM_PERMISSAO",
    });
    await expect(fonteAna.obterChamado(9999)).rejects.toMatchObject({ codigo: "SEM_PERMISSAO" });
  });

  it("TI recebe CHAMADO_NAO_ENCONTRADO para número inexistente", async () => {
    await expect(criarFonteSimulada(TECNICO.id).obterChamado(9999)).rejects.toMatchObject({
      codigo: "CHAMADO_NAO_ENCONTRADO",
    });
  });
});

describe("perfil e primeiro acesso", () => {
  it("Ana começa sem departamento e o cadastro fica salvo", async () => {
    const fonte = criarFonteSimulada(ANA.id);
    expect((await fonte.obterMeuPerfil()).departamento).toBeNull();
    await fonte.atualizarMeuPerfil({ departamento: "  Engenharia ", telefone: "" });
    const perfil = await fonte.obterMeuPerfil();
    expect(perfil.departamento).toBe("Engenharia");
    expect(perfil.telefone).toBeNull();
  });

  it("departamento vazio dá CAMPO_OBRIGATORIO com erro no campo", async () => {
    const erro = await criarFonteSimulada(ANA.id)
      .atualizarMeuPerfil({ departamento: " ", telefone: null })
      .catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroApp);
    expect((erro as ErroApp).codigo).toBe("CAMPO_OBRIGATORIO");
    expect((erro as ErroApp).campos[0].campo).toBe("departamento");
  });

  it("atualizar o perfil não muda o papel", async () => {
    const fonte = criarFonteSimulada(ANA.id);
    await fonte.atualizarMeuPerfil({ departamento: "Obras", telefone: null });
    expect((await fonte.obterMeuPerfil()).papel).toBe("solicitante");
  });

  it("perfis públicos não expõem e-mail nem telefone", async () => {
    const perfis = await criarFonteSimulada(ANA.id).listarPerfisPublicos();
    for (const p of perfis) {
      expect(p).not.toHaveProperty("email");
      expect(p).not.toHaveProperty("telefone");
    }
  });
});

describe("contadores e avisos de mudança", () => {
  it("conta fila e meus atendimentos do técnico", async () => {
    // Exemplos na data de hoje: as automações usam o relógio de verdade (com a data fixa, as 48 h úteis
    // já teriam concluído chamados parados — ADR 0019).
    gravarEstado(estadoInicial(new Date()));
    const contadores = await criarFonteSimulada(TECNICO.id).obterContadores();
    expect(contadores.fila).toBe(7);
    expect(contadores.meusAtendimentos).toBe(3); // como no mockup: "3 em atendimento"
  });

  it("avisa quem está ouvindo quando os dados mudam", async () => {
    const fonte = criarFonteSimulada(ANA.id);
    // Antes de ouvir: aplica as automações por tempo (dependem do relógio de verdade e mudariam os dados).
    await fonte.obterMeuPerfil();
    let avisos = 0;
    const cancelar = fonte.aoMudar(() => avisos++);
    await fonte.atualizarMeuPerfil({ departamento: "Obras", telefone: null });
    cancelar();
    await fonte.atualizarMeuPerfil({ departamento: "Financeiro", telefone: null });
    expect(avisos).toBe(1);
  });
});

describe('"O problema voltou" e outros chamados do solicitante (migration 0033)', () => {
  it("abre um chamado novo ligado ao concluído da própria pessoa", async () => {
    const ana = criarFonteSimulada(ANA.id);
    const anterior = await ana.obterChamado(35);
    expect(anterior.status).toBe("concluido");
    const campos = await ana.listarCamposForm(anterior.categoriaId);
    const respostas = Object.fromEntries(
      campos
        .filter((c) => c.obrigatorio)
        .map((c) => [c.chave, c.opcoes[0] ?? "Voltou a acontecer"]),
    );
    const { id } = await ana.criarChamado({
      categoriaId: anterior.categoriaId,
      titulo: "O problema voltou: notebook lento",
      respostas,
      anexos: [],
      continuacaoDe: 35,
    });
    expect((await ana.obterChamado(id)).continuacaoDe).toBe(35);
  });

  it("não continua chamado aberto nem de outra pessoa", async () => {
    const ana = criarFonteSimulada(ANA.id);
    await expect(
      ana.criarChamado({
        categoriaId: 4,
        titulo: "Voltou",
        respostas: {},
        anexos: [],
        // #42 é Novo: nunca é concluído sozinho (as 48 h só contam depois de iniciar), então o
        // teste não depende da data em que roda.
        continuacaoDe: 42,
      }),
    ).rejects.toMatchObject({ codigo: "SEM_PERMISSAO" });
  });

  it("a TI vê os últimos chamados do solicitante, sem o atual", async () => {
    const ti = criarFonteSimulada(TECNICO.id);
    const outros = await ti.listarChamadosDoSolicitante(ANA.id, 41);
    expect(outros.length).toBeGreaterThan(0);
    expect(outros.every((c) => c.solicitanteId === ANA.id && c.id !== 41)).toBe(true);
    expect(await criarFonteSimulada(ANA.id).listarChamadosDoSolicitante(ANA.id, 41)).toEqual([]);
  });
});
