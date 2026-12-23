"use client";

import { useSearchParams } from "next/navigation";
import { Segmentado } from "@/components/ui/Segmentado";

/**
 * "Quadro | Lista": trocam a visão mantendo os filtros escolhidos. Fica na linha dos filtros, perto do
 * conteúdo (relatório do Renato, 21/12/2026 — antes ficava na barra escura do topo).
 */
export function AbasVisao({ visao }: { visao: "quadro" | "lista" }) {
  const parametros = useSearchParams();
  const link = (destino: "quadro" | "lista") => {
    const p = new URLSearchParams(parametros.toString());
    if (destino === "lista") p.set("visao", "lista");
    else {
      // "Agrupar por" e a ordem só existem na Lista.
      p.delete("visao");
      p.delete("agrupar");
      p.delete("ordem");
    }
    const texto = p.toString();
    return texto ? `/atendimento?${texto}` : "/atendimento";
  };
  return (
    <Segmentado
      rotuloAcessivel="Visão"
      valor={visao}
      opcoes={[
        { valor: "quadro", rotulo: "Quadro", href: link("quadro") },
        { valor: "lista", rotulo: "Lista", href: link("lista") },
      ]}
    />
  );
}
