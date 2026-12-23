import { describe, expect, it } from "vitest";
import { assuntoEmail, corpoEmail, linkEmailDoChamado, type DadosEmail } from "./email";

const DADOS: DadosEmail = {
  chamado: {
    id: 4,
    titulo: "Teste",
    status: "em_andamento",
    criadoEm: "2026-12-21T21:49:00-03:00",
    prazoSla: "2026-12-24T18:00:00-03:00",
  },
  solicitante: { nome: "Domma Incorporações", email: "domma.incorporacoes@dommainc.com.br" },
  responsavelNome: "Renato Rego",
  categoria: "Solicitações de acesso e Permissões › Sienge › Financeiro",
  autorNome: "Renato Rego",
  origem: "https://central.exemplo.com",
};

describe("e-mail com o resumo do chamado (relatório do Renato)", () => {
  it("assunto: ID do chamado e responsável", () => {
    expect(assuntoEmail(DADOS)).toBe("Chamado #4 – Responsável: Renato Rego");
    expect(assuntoEmail({ ...DADOS, responsavelNome: null })).toBe(
      "Chamado #4 – Responsável: ainda sem responsável",
    );
  });

  it("corpo: resumo com previsão e link do chamado", () => {
    const corpo = corpoEmail(DADOS);
    expect(corpo).toContain("Olá, Domma!");
    expect(corpo).toContain("Categoria: Solicitações de acesso e Permissões › Sienge › Financeiro");
    expect(corpo).toContain("Previsão de conclusão: 24/12/2026 18:00");
    expect(corpo).toContain("https://central.exemplo.com/chamados/4");
    expect(corpoEmail({ ...DADOS, chamado: { ...DADOS.chamado, prazoSla: null } })).toContain(
      "Previsão de conclusão: a definir",
    );
  });

  it("link: Para = quem abriu, sem CC, texto codificado com quebras CRLF", () => {
    const link = linkEmailDoChamado(DADOS);
    expect(link.startsWith("mailto:domma.incorporacoes%40dommainc.com.br?subject=")).toBe(true);
    expect(link).not.toContain("cc=");
    expect(link).toContain("%0D%0A");
    const corpo = decodeURIComponent(new URL(link).searchParams.get("body") ?? "");
    expect(corpo).toContain("Assunto: Teste");
  });
});
