// Tela de atendimento (layout novo, parte 3). Sem CSS nos testes: versão celular e computador aparecem juntas,
// por isso alguns botões existem em dobro (*AllBy*).

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProvedorToast } from "@/components/ui/Toast";
import { ProvedorDados } from "@/lib/dados/provedor";
import {
  _reiniciarParaTestes,
  estadoInicial,
  gravarEstado,
  lerEstado,
} from "@/lib/dados/simulada/armazenamento";
import { USUARIOS_SIMULADOS } from "@/lib/dados/simulada/usuarios";
import { AtendimentoChamado } from "./AtendimentoChamado";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/atendimento/41",
  useSearchParams: () => new URLSearchParams(),
}));

const [, , RAFAEL, THIAGO] = USUARIOS_SIMULADOS;

function renderizar(usuario = RAFAEL, id = 41) {
  return render(
    <ProvedorToast>
      <ProvedorDados usuario={{ id: usuario.id, nome: usuario.nome, papel: usuario.papel }}>
        <AtendimentoChamado id={id} />
      </ProvedorDados>
    </ProvedorToast>,
  );
}

const painelAcoes = () => screen.getByRole("region", { name: "Ações" });
const chamado = (id: number) => lerEstado().chamados.find((c) => c.id === id)!;

beforeEach(() => {
  localStorage.clear();
  _reiniciarParaTestes();
  gravarEstado(estadoInicial());
  globalThis.URL.createObjectURL = vi.fn(() => "blob:x");
  globalThis.URL.revokeObjectURL = vi.fn();
});

describe("AtendimentoChamado", () => {
  it("conversa + nota interna marcada; eventos só no Histórico da lateral; contato do solicitante", async () => {
    renderizar();
    expect(await screen.findByText(/Consegue abrir o Outlook pelo navegador/)).toBeInTheDocument();
    // A nota interna aparece na mesma conversa, com o rótulo (layout novo).
    const nota = await screen.findByText(/49,8 GB/);
    expect(nota.parentElement?.parentElement).toHaveTextContent(/Nota interna/);
    const historico = await screen.findByRole("region", { name: "Histórico" });
    expect(within(historico).getByText("Aberto por Ana Souza")).toBeInTheDocument();
    expect(within(historico).getByText(/Em atendimento → Aguardando/)).toBeInTheDocument();
    const conversa = screen.getByRole("list", { name: "Conversa do chamado" });
    expect(within(conversa).queryByText(/iniciou o atendimento/)).not.toBeInTheDocument();
    const solicitante = await screen.findByRole("region", { name: "Solicitante" });
    expect(within(solicitante).getByText("Ana Souza")).toBeInTheDocument();
    expect(within(solicitante).getByText("ana@teste.local")).toBeInTheDocument();
    expect(within(solicitante).getByRole("link", { name: "Falar no Teams" })).toHaveAttribute(
      "href",
      "https://teams.microsoft.com/l/chat/0/0?users=ana%40teste.local",
    );
    expect(screen.getByText(/ID 41/)).toBeInTheDocument();
  });

  it("em 'Aguardando usuário' as ações são só: concluir, transferir e cancelar (ADR 0014)", async () => {
    renderizar();
    await screen.findByText(/Consegue abrir o Outlook pelo navegador/);
    const nomes = within(painelAcoes())
      .getAllByRole("button")
      .map((b) => b.getAttribute("aria-label") ?? b.textContent);
    expect(nomes).toEqual(["Marcar como concluído", "Transferir", "Cancelar chamado"]);
  });

  it("Nota interna: aba em cima do campo; grava como interna e entra na conversa", async () => {
    renderizar();
    await screen.findByText(/Consegue abrir o Outlook pelo navegador/);
    fireEvent.click(screen.getByRole("button", { name: /Nota interna/, pressed: false }));
    expect(screen.getByText(/O solicitante não recebe nada/)).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Nota interna" }), {
      target: { value: "Verificar licença do Office" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Salvar nota interna" }));
    await waitFor(() =>
      expect(lerEstado().mensagens.at(-1)).toMatchObject({
        conteudo: "Verificar licença do Office",
        interna: true,
      }),
    );
    expect(await screen.findByText("Verificar licença do Office")).toBeInTheDocument();
  });

  it("responder na conversa nunca grava como interna", async () => {
    renderizar();
    await screen.findByText(/Consegue abrir o Outlook pelo navegador/);
    fireEvent.change(screen.getByRole("textbox", { name: "Mensagem" }), {
      target: { value: "Pode testar de novo?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    await waitFor(() =>
      expect(lerEstado().mensagens.at(-1)).toMatchObject({ conteudo: "Pode testar de novo?" }),
    );
    expect(lerEstado().mensagens.at(-1)?.interna).toBe(false);
  });

  it("concluir pelo modal encerra o chamado, mesmo sem resposta do solicitante", async () => {
    renderizar();
    await screen.findByText(/Consegue abrir o Outlook pelo navegador/);
    fireEvent.click(within(painelAcoes()).getByRole("button", { name: "Marcar como concluído" }));
    const modal = await screen.findByRole("dialog", { hidden: true });
    fireEvent.click(
      within(modal).getByRole("button", { name: "Marcar como concluído", hidden: true }),
    );
    await waitFor(() => expect(chamado(41).status).toBe("concluido"));
    expect(await screen.findByText("Chamado #41 concluído.")).toBeInTheDocument();
  });

  it("transferir exige técnico e motivo; depois grava a transferência", async () => {
    renderizar();
    await screen.findByText(/Consegue abrir o Outlook pelo navegador/);
    fireEvent.click(within(painelAcoes()).getByRole("button", { name: "Transferir" }));
    const modal = await screen.findByRole("dialog", { hidden: true });
    const confirmar = () =>
      fireEvent.click(within(modal).getByRole("button", { name: "Transferir", hidden: true }));

    confirmar();
    expect(
      await within(modal).findByText("Preencha o campo Técnico de destino para continuar."),
    ).toBeInTheDocument();

    fireEvent.change(within(modal).getByRole("combobox", { hidden: true }), {
      target: { value: THIAGO.id },
    });
    confirmar();
    expect(await within(modal).findByText("Informe o motivo para continuar.")).toBeInTheDocument();

    fireEvent.change(within(modal).getByRole("textbox", { hidden: true }), {
      target: { value: "Thiago cuida de e-mail" },
    });
    confirmar();
    await waitFor(() =>
      expect(chamado(41)).toMatchObject({ status: "transferido", responsavelId: THIAGO.id }),
    );
    // O motivo aparece no Histórico da lateral.
    const historico = await screen.findByRole("region", { name: "Histórico" });
    expect(
      await within(historico).findByText(
        "Transferido por Rafael Lima para Thiago Martins — Thiago cuida de e-mail",
      ),
    ).toBeInTheDocument();
  });

  it("não iniciado: prazo, chat e nota travados até Iniciar; prioridade já liberada", async () => {
    renderizar(RAFAEL, 34);
    expect(await screen.findByText(/Chamado ainda não iniciado/)).toBeInTheDocument();
    const prazo = screen.getByRole("region", { name: "Prazo do chamado" });
    expect(within(prazo).queryByRole("button", { name: "Definir prazo" })).not.toBeInTheDocument();
    // ADR 0020: a prioridade já pode ser definida antes de iniciar.
    const prioridade = screen.getByRole("region", { name: "Prioridade" });
    expect(within(prioridade).getByRole("button", { name: "Alta" })).toBeEnabled();
    expect(
      await screen.findByText("Inicie o chamado para conversar com Diego ou anotar."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Mensagem" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Nota interna/ })).not.toBeInTheDocument();
  });

  it("prioridade: Alta grava, avisa com toast e marca o botão", async () => {
    renderizar(); // #41, em atendimento
    const prioridade = await screen.findByRole("region", { name: "Prioridade" });
    fireEvent.click(within(prioridade).getByRole("button", { name: "Alta" }));
    await waitFor(() => expect(chamado(41).prioridade).toBe("alta"));
    expect(await screen.findByText("Prioridade do chamado #41: Alta.")).toBeInTheDocument();
    expect(within(prioridade).getByRole("button", { name: "Alta" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("Definir prazo: depois de iniciar, atalho + confirmar grava e mostra no histórico", async () => {
    renderizar(RAFAEL, 34);
    fireEvent.click(
      within(await screen.findByRole("region", { name: "Ações" })).getByRole("button", {
        name: "Iniciar",
      }),
    );
    await waitFor(() => expect(chamado(34).status).toBe("em_andamento"));
    const prazo = await screen.findByRole("region", { name: "Prazo do chamado" });
    expect(within(prazo).getByText("Sem prazo")).toBeInTheDocument();
    await within(prazo).findByRole("button", { name: "Definir prazo" });
    fireEvent.click(within(prazo).getByRole("button", { name: "Definir prazo" }));
    const modal = await screen.findByRole("dialog", { name: "Definir prazo", hidden: true });
    // Próximo dia útil: "Amanhã 18h" ou, na sexta e no sábado, "Segunda 18h".
    fireEvent.click(
      await within(modal).findByRole("button", {
        name: /^(Amanhã|Segunda|Terça|Quarta|Quinta|Sexta) 18h$/,
        hidden: true,
      }),
    );
    expect(within(modal).queryByRole("textbox", { hidden: true })).not.toBeInTheDocument(); // sem motivo
    fireEvent.click(within(modal).getByRole("button", { name: "Definir prazo", hidden: true }));
    await waitFor(() => expect(chamado(34).prazoSla).not.toBeNull());
    expect(await screen.findByText(/Prazo definido por Rafael Lima/)).toBeInTheDocument();
  });

  it("Alterar prazo exige o motivo", async () => {
    renderizar(); // #41 já tem prazo
    const prazo = await screen.findByRole("region", { name: "Prazo do chamado" });
    const anterior = chamado(41).prazoSla;
    fireEvent.click(within(prazo).getByRole("button", { name: "Alterar prazo" }));
    const modal = await screen.findByRole("dialog", { name: "Alterar prazo", hidden: true });
    fireEvent.click(within(modal).getByRole("button", { name: "Em 3 dias úteis", hidden: true }));
    fireEvent.click(within(modal).getByRole("button", { name: "Alterar prazo", hidden: true }));
    expect(await within(modal).findByText("Informe o motivo para continuar.")).toBeInTheDocument();
    expect(chamado(41).prazoSla).toBe(anterior);

    fireEvent.change(within(modal).getByRole("textbox", { hidden: true }), {
      target: { value: "Aguardando a licença do Office" },
    });
    fireEvent.click(within(modal).getByRole("button", { name: "Alterar prazo", hidden: true }));
    await waitFor(() => expect(chamado(41).prazoSla).not.toBe(anterior));
  });

  it("transferido para outro técnico: quem não é o destino só cancela", async () => {
    renderizar(THIAGO, 39); // #39 foi transferido para o Rafael
    await screen.findByRole("region", { name: "Ações" });
    const nomes = () =>
      within(painelAcoes())
        .getAllByRole("button")
        .map((b) => b.getAttribute("aria-label") ?? b.textContent);
    expect(nomes()).toEqual(["Cancelar chamado"]);
  });
});
