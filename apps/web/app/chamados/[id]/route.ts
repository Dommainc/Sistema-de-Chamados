// Link universal /chamados/42 (usado nos avisos do Teams): redireciona o solicitante para /meus-chamados/42 e a
// TI para /atendimento/42. A sessão vem de obterUsuarioSessao, que serve às duas camadas (simulada e real).

import { NextResponse, type NextRequest } from "next/server";
import { destinoLinkUniversal } from "@/lib/rotas";
import { obterUsuarioSessao } from "@/lib/sessao-servidor";

export async function GET(request: NextRequest, ctx: RouteContext<"/chamados/[id]">) {
  const { id } = await ctx.params;
  const usuario = await obterUsuarioSessao();
  const destino = usuario ? destinoLinkUniversal(id, usuario.papel) : "/login";
  return NextResponse.redirect(new URL(destino, request.url));
}
