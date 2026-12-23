import { describe, expect, it } from "vitest";
import { separarLinks } from "./links";

describe("separarLinks", () => {
  it("texto sem endereço fica inteiro", () => {
    expect(separarLinks("Bom dia, tudo certo?")).toEqual([
      { tipo: "texto", texto: "Bom dia, tudo certo?" },
    ]);
  });

  it("marca o endereço do Sienge no meio do texto (caso do relatório)", () => {
    expect(separarLinks("https://domma.sienge.com.br/sienge/\n\nAcesse esse link")).toEqual([
      {
        tipo: "link",
        texto: "https://domma.sienge.com.br/sienge/",
        url: "https://domma.sienge.com.br/sienge/",
      },
      { tipo: "texto", texto: "\n\nAcesse esse link" },
    ]);
  });

  it("deixa a pontuação final fora do link", () => {
    expect(separarLinks("Veja http://exemplo.com.")).toEqual([
      { tipo: "texto", texto: "Veja " },
      { tipo: "link", texto: "http://exemplo.com", url: "http://exemplo.com" },
      { tipo: "texto", texto: "." },
    ]);
  });

  it("www. vira https://", () => {
    expect(separarLinks("(www.domma.com.br)")).toEqual([
      { tipo: "texto", texto: "(" },
      { tipo: "link", texto: "www.domma.com.br", url: "https://www.domma.com.br" },
      { tipo: "texto", texto: ")" },
    ]);
  });

  it("não aceita javascript: nem outros esquemas", () => {
    expect(separarLinks("javascript:alert(1)")).toEqual([
      { tipo: "texto", texto: "javascript:alert(1)" },
    ]);
  });

  it("vários links", () => {
    const t = separarLinks("a https://x.com b https://y.com");
    expect(t.filter((p) => p.tipo === "link")).toHaveLength(2);
  });
});
