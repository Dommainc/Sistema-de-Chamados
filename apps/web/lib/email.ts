// E-mail com o resumo do chamado (relatório do Renato, 21/12/2026). Só um link `mailto:` que abre o
// programa de e-mail do computador já preenchido — nada é enviado pela Central (integrações: só login e bot).
//   Para: quem abriu · Assunto: "Chamado #ID – Responsável: Nome" · Corpo: resumo · CC: em branco (a TI
//   preenche à mão, ex.: numa transferência).

import type { Chamado } from "@/lib/dominio/tipos";
import { formatarDataHora, formatarNumeroChamado } from "@/lib/formato";
import { rotuloStatus } from "@/lib/status";

export interface DadosEmail {
  chamado: Pick<Chamado, "id" | "titulo" | "status" | "criadoEm" | "prazoSla">;
  solicitante: { nome: string; email: string };
  responsavelNome: string | null;
  /** "Solicitações de acesso e Permissões › Sienge › Financeiro" */
  categoria: string;
  /** Quem está escrevendo (assinatura). */
  autorNome: string;
  /** Endereço da Central (ex.: https://central.dommainc.com.br), para o link do chamado. */
  origem: string;
}

export function assuntoEmail(d: DadosEmail): string {
  return `Chamado ${formatarNumeroChamado(d.chamado.id)} – Responsável: ${
    d.responsavelNome ?? "ainda sem responsável"
  }`;
}

export function corpoEmail(d: DadosEmail): string {
  const c = d.chamado;
  const primeiro = d.solicitante.nome.split(" ")[0];
  return [
    `Olá, ${primeiro}!`,
    "",
    `Segue o resumo do seu chamado ${formatarNumeroChamado(c.id)}:`,
    "",
    `Assunto: ${c.titulo}`,
    `Categoria: ${d.categoria}`,
    `Situação: ${rotuloStatus(c.status, "solicitante").texto}`,
    `Aberto em: ${formatarDataHora(c.criadoEm)}`,
    `Responsável: ${d.responsavelNome ?? "ainda sem responsável"}`,
    `Previsão de conclusão: ${c.prazoSla ? formatarDataHora(c.prazoSla) : "a definir"}`,
    "",
    `Acompanhe e responda pela Central: ${d.origem}/chamados/${c.id}`,
    "",
    "Atenciosamente,",
    `${d.autorNome} – TI DOMMA`,
  ].join("\n");
}

/** `mailto:` com Para, Assunto e Corpo (quebras de linha como CRLF, que o Outlook entende). */
export function linkEmailDoChamado(d: DadosEmail): string {
  const corpo = corpoEmail(d).replace(/\n/g, "\r\n");
  return (
    `mailto:${encodeURIComponent(d.solicitante.email)}` +
    `?subject=${encodeURIComponent(assuntoEmail(d))}` +
    `&body=${encodeURIComponent(corpo)}`
  );
}
