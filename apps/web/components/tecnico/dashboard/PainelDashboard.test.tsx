// Dashboard da TI (ADR 0013): números do período, com os dados de exemplo (inclui o histórico #1–#29).

import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProvedorToast } from "@/components/ui/Toast";
import { ProvedorDados } from "@/lib/dados/provedor";
import {
  _reiniciarParaTestes,
  estadoInicial,
  gravarEstado,
} from "@/lib/dados/simulada/armazenamento";
import { criarFonteSimulada } from "@/lib/dados/simulada";
import { USUARIOS_SIMULADOS } from "@/lib/dados/simulada/usuarios";
import { PainelDashboard } from "./PainelDashboard";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/atendimento/dashboard",
  useSearchParams: () => new URLSearchParams(),
}));

const [ANA, , RAFAEL] = USUARIOS_SIMULADOS;

function renderizar(usuario = RAFAEL) {
  return render(
    <ProvedorToast>
      <ProvedorDados usuario={{ id: usuario.id, nome: usuario.nome, papel: usuario.papel }}>
        <PainelDashboard />
      </ProvedorDados>
    </ProvedorToast>,
  );
}

beforeEach(() => {
  localStorage.clear();
  _reiniciarParaTestes();
  gravarEstado(estadoInicial());
});

describe("PainelDashboard", () => {
  it("mostra resumo, volume, equipe e prazo/espera dos últimos 30 dias", async () => {
    renderizar();
    expect(await screen.findByText("Abertos agora")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "30 dias", selected: true })).toBeInTheDocument();
    for (const secao of [
      "Resumo",
      "Fila agora",
      "Volume",
      "Por prioridade",
      "Equipe",
      "Qualidade da solução",
      "Prazo e espera",
    ]) {
      expect(screen.getByRole("region", { name: secao })).toBeInTheDocument();
    }
    const equipe = screen.getByRole("region", { name: "Equipe" });
    expect(within(equipe).getByText("Rafael Lima")).toBeInTheDocument();
    expect(within(equipe).getByText("Thiago Martins")).toBeInTheDocument();
    expect(screen.getByText(/Achei um headset sobrando/)).toBeInTheDocument();
    // Pesquisa de satisfação (ADR 0015): média, nota por técnico e link para todas.
    expect(screen.getByText("Satisfação média")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver todas as avaliações" })).toHaveAttribute(
      "href",
      "/atendimento/avaliacoes",
    );
    expect(within(equipe).getByRole("columnheader", { name: "Nota média" })).toBeInTheDocument();
  });

  it("compara com o período anterior e mostra os números novos (ADR 0024)", async () => {
    renderizar();
    await screen.findByText("Abertos agora");
    expect(screen.getByText(/^Setas comparam com \d{2}\/\d{2}\/\d{4} a/)).toBeInTheDocument();
    expect(screen.getAllByLabelText(/^Em relação ao período anterior/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/^Típico: (\d|—)/)).toHaveLength(2);
    const fila = screen.getByRole("region", { name: "Fila agora" });
    expect(within(fila).getByText("Aguardando solicitante")).toBeInTheDocument();
    expect(within(fila).getByText("Mais de 7 dias")).toBeInTheDocument();
    const prioridade = screen.getByRole("region", { name: "Por prioridade" });
    for (const p of ["Alta", "Média", "Baixa"]) {
      expect(within(prioridade).getByText(p)).toBeInTheDocument();
    }
    const qualidade = screen.getByRole("region", { name: "Qualidade da solução" });
    expect(within(qualidade).getByText("Resolvidos sem transferência")).toBeInTheDocument();
    expect(within(qualidade).getByText("Fechados sem resposta")).toBeInTheDocument();
    expect(screen.getByText(/^A fila (cresceu|diminuiu)|^Entrou o mesmo/)).toBeInTheDocument();
  });

  it("'Escolher datas' mostra os campos De e Até", async () => {
    renderizar();
    await screen.findByText("Abertos agora");
    expect(screen.queryByLabelText("De")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Escolher datas" }));
    expect(screen.getByLabelText("De")).toBeInTheDocument();
    expect(screen.getByLabelText("Até")).toBeInTheDocument();
  });

  it("solicitante não recebe os dados (RLS)", async () => {
    await expect(
      criarFonteSimulada(ANA.id).listarDadosMetricas(
        "2026-01-01T00:00:00Z",
        "2027-01-01T00:00:00Z",
      ),
    ).rejects.toMatchObject({ codigo: "SEM_PERMISSAO" });
  });
});
