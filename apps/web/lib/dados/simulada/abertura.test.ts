import { beforeEach, describe, expect, it } from "vitest";
import type { ArquivoNovo } from "@/lib/dados/tipos";
import { ErroApp } from "@/lib/erros/catalogo";
import { _reiniciarParaTestes, estadoInicial, gravarEstado, lerEstado } from "./armazenamento";
import { lerArquivo } from "./arquivos";
import { CATEGORIAS } from "./exemplos";
import { criarFonteSimulada } from "./index";
import { USUARIOS_SIMULADOS } from "./usuarios";

const [ANA, BRUNO, RAFAEL] = USUARIOS_SIMULADOS;
const INTERNET = CATEGORIAS.find((c) => c.nome === "Infraestrutura")!;

const RESPOSTAS_OK = {
  item: "Internet",
  local: "Obra Recreio — container do canteiro",
  descricao: "Desde as 8h ninguém consegue acessar a internet.",
};

function arquivo(nome: string, mime: string, tamanho = 1000): ArquivoNovo {
  return {
    arquivo: new Blob(["x".repeat(10)], { type: mime }),
    nome,
    mime,
    tamanho,
    origem: "upload",
  };
}

beforeEach(() => {
  localStorage.clear();
  _reiniciarParaTestes();
  gravarEstado(estadoInicial(new Date("2026-10-06T15:00:00Z")));
});

describe("criarChamado", () => {
  it("abre como pendente, sem responsável, com o próximo número e prazo em horas úteis", async () => {
    const fonte = criarFonteSimulada(ANA.id);
    const maior = Math.max(...lerEstado().chamados.map((c) => c.id));
    const criado = await fonte.criarChamado({
      categoriaId: INTERNET.id,
      titulo: "Sem internet na obra Recreio",
      respostas: RESPOSTAS_OK,
      anexos: [],
    });
    expect(criado.id).toBe(maior + 1);

    const chamado = await fonte.obterChamado(criado.id);
    expect(chamado).toMatchObject({
      status: "pendente",
      responsavelId: null,
      solicitanteId: ANA.id,
      titulo: "Sem internet na obra Recreio",
      respostasForm: RESPOSTAS_OK,
    });
    expect(chamado.prazoSla).toBeNull(); // quem define é a TI (ADR 0009)
  });

  it("registra 'criado' no histórico", async () => {
    const criado = await criarFonteSimulada(ANA.id).criarChamado({
      categoriaId: INTERNET.id,
      titulo: "Sem internet",
      respostas: RESPOSTAS_OK,
      anexos: [],
    });
    const eventos = lerEstado().historico.filter((h) => h.chamadoId === criado.id);
    expect(eventos).toMatchObject([
      { acao: "criado", para: "pendente", publico: true, autorId: ANA.id },
    ]);
  });

  it("guarda os anexos do chamado (arquivo no IndexedDB/memória)", async () => {
    const criado = await criarFonteSimulada(ANA.id).criarChamado({
      categoriaId: INTERNET.id,
      titulo: "Sem internet",
      respostas: RESPOSTAS_OK,
      anexos: [{ ...arquivo("print-20261006-090000.png", "image/png"), origem: "colado" }],
    });
    const anexos = lerEstado().anexos.filter((a) => a.chamadoId === criado.id);
    expect(anexos).toMatchObject([
      { nome: "print-20261006-090000.png", origem: "colado", mensagemId: null, enviadoPor: ANA.id },
    ]);
    expect(await lerArquivo(anexos[0].id)).not.toBeNull();
  });

  it("campos obrigatórios vazios → CAMPO_OBRIGATORIO com a lista de campos e nada é gravado", async () => {
    const antes = lerEstado().chamados.length;
    const erro = await criarFonteSimulada(ANA.id)
      .criarChamado({ categoriaId: INTERNET.id, titulo: "", respostas: {}, anexos: [] })
      .catch((e: unknown) => e as ErroApp);
    expect(erro).toBeInstanceOf(ErroApp);
    expect((erro as ErroApp).campos.map((c) => c.campo)).toEqual([
      "titulo",
      "item",
      "local",
      "descricao",
    ]);
    expect(lerEstado().chamados.length).toBe(antes);
  });

  it("anexo inválido é recusado com a mensagem da API", async () => {
    const fonte = criarFonteSimulada(ANA.id);
    const base = { categoriaId: INTERNET.id, titulo: "Sem internet", respostas: RESPOSTAS_OK };
    await expect(
      fonte.criarChamado({ ...base, anexos: [arquivo("setup.exe", "application/x-msdownload")] }),
    ).rejects.toMatchObject({ codigo: "ANEXO_TIPO_INVALIDO" });
    await expect(
      fonte.criarChamado({
        ...base,
        anexos: [arquivo("video.png", "image/png", 11 * 1024 * 1024)],
      }),
    ).rejects.toMatchObject({ codigo: "ANEXO_MUITO_GRANDE" });
  });

  it("o novo chamado só aparece para o dono e para a TI", async () => {
    const criado = await criarFonteSimulada(ANA.id).criarChamado({
      categoriaId: INTERNET.id,
      titulo: "Sem internet",
      respostas: RESPOSTAS_OK,
      anexos: [],
    });
    await expect(criarFonteSimulada(BRUNO.id).obterChamado(criado.id)).rejects.toMatchObject({
      codigo: "SEM_PERMISSAO",
    });
    const fila = await criarFonteSimulada(RAFAEL.id).listarChamados({ escopo: "fila" });
    expect(fila.some((c) => c.id === criado.id)).toBe(true);
  });

  it("técnico também abre chamado (ADR 0005)", async () => {
    const criado = await criarFonteSimulada(RAFAEL.id).criarChamado({
      categoriaId: INTERNET.id,
      titulo: "Wi-Fi da sala de reunião",
      respostas: RESPOSTAS_OK,
      anexos: [],
    });
    expect((await criarFonteSimulada(RAFAEL.id).obterChamado(criado.id)).solicitanteId).toBe(
      RAFAEL.id,
    );
  });
});

describe("definirPrazo (ADR 0009)", () => {
  const daqui = (horas: number) => new Date(Date.now() + horas * 3_600_000).toISOString();
  /** Dia de semana daqui a pelo menos `dias`, 12h em São Paulo (15h UTC): dentro do expediente. */
  const diaUtil = (dias: number) => {
    const d = new Date(Date.now() + dias * 86_400_000);
    while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 1);
    d.setUTCHours(15, 0, 0, 0);
    return d.toISOString();
  };

  /** Abre um chamado e a TI inicia (prazo só depois de iniciar — ADR 0012). */
  async function novoChamado() {
    const { id } = await criarFonteSimulada(ANA.id).criarChamado({
      categoriaId: INTERNET.id,
      titulo: "Sem internet",
      respostas: RESPOSTAS_OK,
      anexos: [],
    });
    await expect(criarFonteSimulada(RAFAEL.id).definirPrazo(id, daqui(5))).rejects.toMatchObject({
      codigo: "CHAMADO_NAO_INICIADO",
    });
    await criarFonteSimulada(RAFAEL.id).executarAcao(id, "assumir");
    return id;
  }

  it("TI define; alterar exige motivo; o solicitante é avisado e vê no histórico", async () => {
    const id = await novoChamado();
    const ti = criarFonteSimulada(RAFAEL.id);
    const definido = await ti.definirPrazo(id, diaUtil(1));
    expect(new Date(definido.prazoSla ?? 0).getTime()).toBeGreaterThan(Date.now());
    await expect(ti.definirPrazo(id, diaUtil(8))).rejects.toMatchObject({
      codigo: "MOTIVO_OBRIGATORIO",
    });
    await ti.definirPrazo(id, diaUtil(8), "Aguardando a peça");

    const historico = await criarFonteSimulada(ANA.id).listarHistorico(id);
    const prazos = historico.filter((h) => h.acao === "prazo_definido");
    expect(prazos).toHaveLength(2);
    expect(prazos[1].detalhe).toMatchObject({ motivo: "Aguardando a peça" });
    expect(prazos[1].detalhe.prazo_anterior).toBeDefined();
    const avisos = lerEstado().notificacoes.filter(
      (n) => n.chamadoId === id && n.tipo === "prazo_definido",
    );
    expect(avisos.map((n) => n.destinatarioId)).toEqual([ANA.id, ANA.id]);
  });

  it("prazo em fim de semana ou fora do expediente é recusado; o fim do expediente vale", async () => {
    const id = await novoChamado();
    const ti = criarFonteSimulada(RAFAEL.id);
    const sabado = new Date(diaUtil(1));
    while (sabado.getUTCDay() !== 6) sabado.setUTCDate(sabado.getUTCDate() + 1);
    await expect(ti.definirPrazo(id, sabado.toISOString())).rejects.toMatchObject({
      codigo: "PRAZO_FORA_DO_EXPEDIENTE",
      message: "Escolha um dia útil, entre 8h e 20h, para o prazo.",
    });
    const noite = new Date(diaUtil(1));
    noite.setUTCHours(23, 30); // 20h30 em São Paulo
    await expect(ti.definirPrazo(id, noite.toISOString())).rejects.toMatchObject({
      codigo: "PRAZO_FORA_DO_EXPEDIENTE",
    });
    noite.setUTCHours(23, 0); // 20h em São Paulo: "até as 20h" vale
    expect((await ti.definirPrazo(id, noite.toISOString())).prazoSla).not.toBeNull();
  });

  it("prazo no passado ou depois de 1 ano é recusado; solicitante não define", async () => {
    const id = await novoChamado();
    const ti = criarFonteSimulada(RAFAEL.id);
    await expect(ti.definirPrazo(id, daqui(-1))).rejects.toMatchObject({
      codigo: "PRAZO_INVALIDO",
    });
    await expect(ti.definirPrazo(id, daqui(24 * 400))).rejects.toMatchObject({
      codigo: "PRAZO_INVALIDO",
    });
    await expect(criarFonteSimulada(ANA.id).definirPrazo(id, daqui(5))).rejects.toMatchObject({
      codigo: "SEM_PERMISSAO",
    });
  });
});
