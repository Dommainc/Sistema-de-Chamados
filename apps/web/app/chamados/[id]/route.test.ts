import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UsuarioSessao } from "@/lib/dados/tipos";

const sessao = vi.hoisted(() => ({ usuario: null as UsuarioSessao | null }));
vi.mock("@/lib/sessao-servidor", () => ({
  obterUsuarioSessao: async () => sessao.usuario,
}));

import { GET } from "./route";

async function abrir(id: string): Promise<string | null> {
  const resposta = await GET(new NextRequest(`https://central.teste/chamados/${id}`), {
    params: Promise.resolve({ id }),
  });
  return resposta.headers.get("location");
}

describe("link universal /chamados/[id]", () => {
  beforeEach(() => {
    sessao.usuario = null;
  });

  it("leva o solicitante para a conversa do chamado", async () => {
    sessao.usuario = { id: "u1", nome: "Ana Souza", papel: "solicitante" };
    expect(await abrir("42")).toBe("https://central.teste/meus-chamados/42");
  });

  it("leva a TI para a tela de atendimento", async () => {
    sessao.usuario = { id: "u2", nome: "Rafael Lima", papel: "ti" };
    expect(await abrir("42")).toBe("https://central.teste/atendimento/42");
  });

  it("sem sessão, vai para o login", async () => {
    expect(await abrir("42")).toBe("https://central.teste/login");
  });
});
