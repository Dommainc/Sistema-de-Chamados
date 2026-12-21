// Leitura em páginas (P-051): lerTodas e emLotes.

import { PostgrestError } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { emLotes, lerTodas } from "./leitura";

/** Consulta paginada de mentira sobre `linhas`, cortando em `corte` linhas por pedido. */
function paginaFalsa(linhas: number[], corte: number) {
  const pedidos: [number, number][] = [];
  const pagina = async (de: number, ate: number) => {
    pedidos.push([de, ate]);
    const fim = Math.min(ate + 1, de + corte);
    return { data: linhas.slice(de, fim), error: null, count: linhas.length };
  };
  return { pagina, pedidos };
}

describe("lerTodas", () => {
  const linhas = Array.from({ length: 2345 }, (_, i) => i + 1);

  it("junta as páginas até o total contado, sem pedido a mais", async () => {
    const { pagina, pedidos } = paginaFalsa(linhas, 1000);
    expect(await lerTodas(pagina)).toEqual(linhas);
    expect(pedidos).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it("servidor que corta menos que a página: continua de onde parou", async () => {
    const { pagina } = paginaFalsa(linhas, 300);
    expect(await lerTodas(pagina)).toEqual(linhas);
  });

  it("consulta vazia: um pedido só", async () => {
    const { pagina, pedidos } = paginaFalsa([], 1000);
    expect(await lerTodas(pagina)).toEqual([]);
    expect(pedidos).toHaveLength(1);
  });

  it("com chave, a linha repetida entre páginas aparece uma vez", async () => {
    let chamada = 0;
    const pagina = async () => {
      chamada += 1;
      const data = chamada === 1 ? [3, 2] : chamada === 2 ? [2, 1] : [];
      return { data, error: null, count: 4 };
    };
    expect(await lerTodas(pagina, (n) => n)).toEqual([3, 2, 1]);
  });

  it("erro do Supabase vira erro do catálogo (nunca a mensagem crua)", async () => {
    const pagina = async () => ({
      data: null,
      error: new PostgrestError({
        code: "42501",
        message: "permission denied for table x",
        details: "",
        hint: "",
      }),
      count: null,
    });
    await expect(lerTodas(pagina)).rejects.toMatchObject({ codigo: "SEM_PERMISSAO" });
  });
});

describe("emLotes", () => {
  it("divide em lotes do tamanho pedido, o último com o resto", () => {
    expect(emLotes([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(emLotes([], 2)).toEqual([]);
  });
});
