"use client";

import { Star } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { Segmentado } from "@/components/ui/Segmentado";
import { BotaoRelatorio } from "./BotaoRelatorio";
import { useConsulta } from "@/lib/dados/provedor";
import type { FonteDeDados } from "@/lib/dados/tipos";
import { COR_PRIORIDADE } from "@/components/tecnico/cores";
import type { Prioridade } from "@/lib/dominio/tipos";
import { formatarDataHora } from "@/lib/formato";
import {
  calcularMetricas,
  comparar,
  formatarHorasUteis,
  formatarNota,
  montarPeriodo,
  periodoAnterior,
  recortarDadosMetricas,
  type ChavePeriodo,
  type ItemRanking,
  type Metricas,
  type Periodo,
} from "@/lib/metricas";
import { rotuloStatus } from "@/lib/status";

const OPCOES_PERIODO: { valor: ChavePeriodo; rotulo: string }[] = [
  { valor: "7d", rotulo: "7 dias" },
  { valor: "30d", rotulo: "30 dias" },
  { valor: "mes", rotulo: "Este mês" },
  { valor: "mes_passado", rotulo: "Mês passado" },
  { valor: "datas", rotulo: "Escolher datas" },
];

const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
const ddmmaaaa = (dia: string) => `${ddmm(dia)}/${dia.slice(0, 4)}`;
const porcento = (parte: number, total: number) =>
  total ? `${Math.round((parte / total) * 100)}%` : "—";
const fracao = (parte: number, total: number) => (total ? parte / total : null);
const rotuloPrioridade = (p: Prioridade) => COR_PRIORIDADE[p]?.rotulo ?? "Crítica";

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section aria-label={titulo} className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{titulo}</h2>
      {children}
    </section>
  );
}

function Quadro({
  titulo,
  children,
  className = "",
}: {
  titulo?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-col gap-3 rounded-2xl border border-borda bg-superficie p-4 shadow-sm ${className}`}
    >
      {titulo ? (
        <h3 className="text-xs font-semibold tracking-wider text-texto-suave uppercase">
          {titulo}
        </h3>
      ) : null}
      {children}
    </div>
  );
}

function Numero({
  rotulo,
  valor,
  detalhe,
  destaque = "",
  comparacao,
  children,
}: {
  rotulo: string;
  valor: React.ReactNode;
  detalhe?: string;
  /** Seta em relação ao período anterior (ADR 0024). */
  comparacao?: React.ReactNode;
  /** Classe de cor do número (ex.: vencidos em vermelho). */
  destaque?: string;
  /** Extra embaixo (ex.: link "Ver todas as avaliações"). */
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl border border-borda bg-superficie p-4 shadow-sm">
      <p className="text-sm text-texto-suave">{rotulo}</p>
      <p className={`text-3xl font-bold ${destaque}`}>{valor}</p>
      {detalhe ? <p className="text-xs text-texto-suave">{detalhe}</p> : null}
      {comparacao}
      {children}
    </div>
  );
}

/**
 * "↑ 20% · antes 10": atual x período anterior (ADR 0024). Verde quando melhorou, vermelho quando piorou,
 * cinza quando não há certo ou errado (ex.: mais chamados abertos).
 */
function Variacao({
  atual,
  anterior,
  melhor,
  formatar,
  emPorcento = true,
}: {
  atual: number | null;
  anterior: number | null;
  /** Qual direção é boa; null = neutra. */
  melhor: "maior" | "menor" | null;
  formatar: (valor: number) => string;
  /** false para valores que já são % ou nota (mostra só a seta e o valor de antes). */
  emPorcento?: boolean;
}) {
  if (anterior === null) {
    return <p className="text-xs text-texto-suave">Período anterior: sem dados</p>;
  }
  const c = comparar(atual, anterior);
  if (!c) return <p className="text-xs text-texto-suave">Antes: {formatar(anterior)}</p>;
  const seta = { subiu: "↑", desceu: "↓", igual: "=" }[c.tendencia];
  const bom =
    c.tendencia === "igual" || melhor === null
      ? null
      : (c.tendencia === "subiu") === (melhor === "maior");
  const cor = bom === null ? "text-texto-suave" : bom ? "text-sucesso" : "text-perigo";
  const quanto =
    emPorcento && c.porcento !== null && c.tendencia !== "igual" ? ` ${c.porcento}%` : "";
  const sentido = { subiu: "subiu", desceu: "caiu", igual: "igual" }[c.tendencia];
  return (
    <p
      className={`text-xs font-semibold ${cor}`}
      aria-label={`Em relação ao período anterior: ${sentido}${quanto}, antes ${formatar(anterior)}`}
    >
      {seta}
      {quanto}{" "}
      <span className="font-normal text-texto-suave">
        {quanto ? "· " : ""}antes {formatar(anterior)}
      </span>
    </p>
  );
}

/** Barras verticais lado a lado: abertos (azul) e concluídos (verde) por dia. */
function GraficoPorDia({ dias }: { dias: Metricas["volume"]["porDia"] }) {
  const maior = Math.max(1, ...dias.map((d) => Math.max(d.total, d.concluidos)));
  const abertos = dias.reduce((s, d) => s + d.total, 0);
  const concluidos = dias.reduce((s, d) => s + d.concluidos, 0);
  const passo = Math.max(1, Math.ceil(dias.length / 8));
  const altura = (n: number) => `${n ? Math.max(4, (n / maior) * 100) : 2}%`;
  const saldo = abertos - concluidos;
  return (
    <figure className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-3 rounded-sm bg-primaria" />
          Abertos <strong>{abertos}</strong>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-3 rounded-sm bg-sucesso" />
          Concluídos <strong>{concluidos}</strong>
        </span>
        <span className="text-texto-suave">
          {saldo > 0
            ? `A fila cresceu ${saldo} no período`
            : saldo < 0
              ? `A fila diminuiu ${-saldo} no período`
              : "Entrou o mesmo tanto que saiu"}
        </span>
      </div>
      <div
        role="img"
        aria-label={`Por dia: ${abertos} abertos e ${concluidos} concluídos no período.`}
        className="flex h-40 items-end gap-[3px]"
      >
        {dias.map((d) => (
          <div
            key={d.dia}
            title={`${ddmm(d.dia)}: ${d.total} aberto(s), ${d.concluidos} concluído(s)`}
            className="flex h-full min-w-0 flex-1 items-end gap-px"
          >
            <div
              className={`min-w-0 flex-1 rounded-t ${d.total ? "bg-primaria" : "bg-superficie-2"}`}
              style={{ height: altura(d.total) }}
            />
            <div
              className={`min-w-0 flex-1 rounded-t ${d.concluidos ? "bg-sucesso" : "bg-superficie-2"}`}
              style={{ height: altura(d.concluidos) }}
            />
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="flex gap-[3px] text-[10px] text-texto-suave">
        {dias.map((d, i) => (
          <span key={d.dia} className="min-w-0 flex-1 overflow-visible whitespace-nowrap">
            {i % passo === 0 ? ddmm(d.dia) : ""}
          </span>
        ))}
      </div>
    </figure>
  );
}

/** Ranking com barras horizontais (categoria, sistema, departamento). */
function Ranking({
  itens,
  vazio,
  cor,
}: {
  itens: ItemRanking[];
  vazio: string;
  /** Classe da barra por item (padrão: azul). */
  cor?: (nome: string) => string;
}) {
  if (itens.length === 0) return <p className="text-sm text-texto-suave">{vazio}</p>;
  const maior = Math.max(1, ...itens.map((i) => i.total));
  return (
    <ul className="flex flex-col gap-2">
      {itens.slice(0, 8).map((i) => (
        <li key={i.nome} className="flex flex-col gap-1 text-sm">
          <span className="flex justify-between gap-2">
            <span className="min-w-0 truncate">{i.nome}</span>
            <strong>{i.total}</strong>
          </span>
          <span className="h-2 rounded-full bg-superficie-2">
            <span
              className={`block h-full rounded-full ${cor?.(i.nome) ?? "bg-primaria"}`}
              style={{ width: `${(i.total / maior) * 100}%` }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}

function SeletorPeriodo({ periodo }: { periodo: Periodo }) {
  const router = useRouter();
  const [escolhendo, setEscolhendo] = useState(periodo.chave === "datas");
  const [de, setDe] = useState(periodo.de);
  const [ate, setAte] = useState(periodo.ate);
  const valor: ChavePeriodo = escolhendo ? "datas" : periodo.chave;
  return (
    <div className="flex flex-col gap-3">
      {/* Celular: as 5 opções rolam de lado em vez de quebrar a tela. */}
      <div className="-mx-4 overflow-x-auto px-4">
        <Segmentado
          rotuloAcessivel="Período"
          valor={valor}
          opcoes={OPCOES_PERIODO.map((o) => ({
            valor: o.valor,
            rotulo: o.rotulo,
            href: o.valor === "datas" ? undefined : `/atendimento/dashboard?periodo=${o.valor}`,
          }))}
          aoMudar={(v) => v === "datas" && setEscolhendo(true)}
        />
      </div>
      {escolhendo ? (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            router.replace(`/atendimento/dashboard?periodo=datas&de=${de}&ate=${ate}`);
          }}
        >
          <label className="flex flex-col gap-1 text-sm font-semibold">
            De
            <input
              type="date"
              value={de}
              max={ate}
              onChange={(e) => setDe(e.target.value)}
              className="min-h-11 rounded-xl border border-borda bg-superficie px-3 font-normal"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Até
            <input
              type="date"
              value={ate}
              min={de}
              onChange={(e) => setAte(e.target.value)}
              className="min-h-11 rounded-xl border border-borda bg-superficie px-3 font-normal"
            />
          </label>
          <button
            type="submit"
            className="min-h-11 rounded-xl bg-primaria px-4 font-semibold text-sobre-primaria hover:bg-primaria-forte"
          >
            Ver período
          </button>
        </form>
      ) : null}
    </div>
  );
}

/** Dashboard da TI (ADR 0013): números do período escolhido, todos em horas úteis. */
export function PainelDashboard({ chave, de, ate }: { chave?: string; de?: string; ate?: string }) {
  const periodo = useMemo(() => montarPeriodo(chave, new Date(), de, ate), [chave, de, ate]);
  const anterior = useMemo(() => periodoAnterior(periodo), [periodo]);
  const inicio = periodo.inicio.toISOString();
  const fim = periodo.fim.toISOString();
  const inicioAnterior = anterior.inicio.toISOString();
  const consultar = useCallback(
    async (f: FonteDeDados) => {
      // Uma leitura só, do início do período anterior até o fim do atual (comparação — ADR 0024).
      const [dados, perfis, categorias] = await Promise.all([
        f.listarDadosMetricas(inicioAnterior, fim),
        f.listarPerfisPublicos(),
        f.listarCategorias(),
      ]);
      const expediente = { ...dados.expediente, feriados: new Set(dados.expediente.feriados) };
      const agora = new Date();
      const calcular = (de: string, ate: string) =>
        calcularMetricas({
          chamados: dados.chamados,
          historico: dados.historico,
          avaliacoes: dados.avaliacoes,
          perfis,
          categorias,
          periodo: { inicio: new Date(de), fim: new Date(ate) },
          agora,
          expediente,
        });
      const metricas = calcular(inicio, fim);
      const metricasAnteriores = calcular(inicioAnterior, inicio);
      // O "Baixar relatório" (Excel) leva só os chamados do período escolhido.
      const relatorio = {
        ...recortarDadosMetricas(dados, inicio, fim),
        perfis,
        categorias,
        expediente,
      };
      return {
        metricas,
        anteriores: metricasAnteriores.resumo,
        expediente: dados.expediente,
        relatorio,
      };
    },
    [inicio, fim, inicioAnterior],
  );
  const { dados, erro, carregando } = useConsulta(consultar);
  const m = dados?.metricas;
  // "08:00" → "8h": o expediente vem da configuração (hoje 8h–20h), não fica escrito na tela.
  const hora = (hhmm: string) => `${Number(hhmm.slice(0, 2))}h`;
  const expediente = dados
    ? `${hora(dados.expediente.inicio)}–${hora(dados.expediente.fim)}`
    : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-texto-suave">
            De {ddmmaaaa(periodo.de)} a {ddmmaaaa(periodo.ate)} · tempos em horas úteis
            {expediente ? ` (seg–sex, ${expediente})` : ""}
          </p>
          <p className="text-sm text-texto-suave">
            Setas comparam com {ddmmaaaa(anterior.de)} a {ddmmaaaa(anterior.ate)}
          </p>
        </div>
        {dados ? (
          <BotaoRelatorio
            entrada={dados.relatorio}
            metricas={dados.metricas}
            de={periodo.de}
            ate={periodo.ate}
            periodoTexto={`${ddmmaaaa(periodo.de)} a ${ddmmaaaa(periodo.ate)}`}
          />
        ) : null}
      </div>
      <SeletorPeriodo key={`${periodo.chave}-${periodo.de}-${periodo.ate}`} periodo={periodo} />

      {carregando ? <p className="text-texto-suave">Carregando números...</p> : null}
      {erro ? <p className="text-perigo">{erro.message}</p> : null}
      {m && dados ? <Conteudo m={m} antes={dados.anteriores} /> : null}
    </div>
  );
}

function Conteudo({ m, antes }: { m: Metricas; antes: Metricas["resumo"] }) {
  const { resumo, volume, fila, prioridades, qualidade, equipe, prazoEspera } = m;
  const n = (v: number) => String(v);
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <>
      <Secao titulo="Resumo">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Numero rotulo="Abertos agora" valor={resumo.abertosAgora} />
          <Numero
            rotulo="Vencidos agora"
            valor={resumo.vencidosAgora}
            destaque={resumo.vencidosAgora ? "text-perigo" : ""}
          />
          <Numero
            rotulo="Abertos no período"
            valor={resumo.abertosNoPeriodo}
            comparacao={
              <Variacao
                atual={resumo.abertosNoPeriodo}
                anterior={antes.abertosNoPeriodo}
                melhor={null}
                formatar={n}
              />
            }
          />
          <Numero
            rotulo="Concluídos no período"
            valor={resumo.concluidosNoPeriodo}
            comparacao={
              <Variacao
                atual={resumo.concluidosNoPeriodo}
                anterior={antes.concluidosNoPeriodo}
                melhor="maior"
                formatar={n}
              />
            }
          />
          <Numero
            rotulo="Tempo médio até iniciar"
            valor={formatarHorasUteis(resumo.tempoMedioIniciar)}
            detalhe={`Típico: ${formatarHorasUteis(resumo.tempoTipicoIniciar)}`}
            comparacao={
              <Variacao
                atual={resumo.tempoMedioIniciar}
                anterior={antes.tempoMedioIniciar}
                melhor="menor"
                formatar={formatarHorasUteis}
              />
            }
          />
          <Numero
            rotulo="Tempo médio até concluir"
            valor={formatarHorasUteis(resumo.tempoMedioConcluir)}
            detalhe={`Típico: ${formatarHorasUteis(resumo.tempoTipicoConcluir)}`}
            comparacao={
              <Variacao
                atual={resumo.tempoMedioConcluir}
                anterior={antes.tempoMedioConcluir}
                melhor="menor"
                formatar={formatarHorasUteis}
              />
            }
          />
          <Numero
            rotulo="Concluídos no prazo"
            valor={porcento(resumo.noPrazo.dentro, resumo.noPrazo.comPrazo)}
            detalhe={`${resumo.noPrazo.dentro} de ${resumo.noPrazo.comPrazo} com prazo`}
            comparacao={
              <Variacao
                atual={fracao(resumo.noPrazo.dentro, resumo.noPrazo.comPrazo)}
                anterior={fracao(antes.noPrazo.dentro, antes.noPrazo.comPrazo)}
                melhor="maior"
                formatar={pct}
                emPorcento={false}
              />
            }
          />
          {/* Pesquisa de satisfação (ADR 0015): média das notas dos concluídos no período. */}
          <Numero
            rotulo="Satisfação média"
            valor={
              <span className="inline-flex items-center gap-1.5">
                <Star aria-hidden="true" className="size-7 fill-amarelo text-amarelo" />
                {formatarNota(resumo.satisfacao.media)}
              </span>
            }
            detalhe={`${resumo.satisfacao.avaliacoes} avaliação(ões) · ${porcento(
              resumo.satisfacao.avaliacoes,
              resumo.satisfacao.concluidos,
            )} dos concluídos`}
            comparacao={
              <Variacao
                atual={resumo.satisfacao.media}
                anterior={antes.satisfacao.media}
                melhor="maior"
                formatar={formatarNota}
                emPorcento={false}
              />
            }
          >
            <Link
              href="/atendimento/avaliacoes"
              className="mt-1 text-sm font-semibold text-primaria underline"
            >
              Ver todas as avaliações
            </Link>
          </Numero>
        </div>
        <p className="text-xs text-texto-suave">
          Típico: metade dos chamados levou até esse tempo. Um chamado parado por dias não muda esse
          número.
        </p>
      </Secao>

      <Secao titulo="Fila agora">
        <div className="grid gap-3 md:grid-cols-3">
          <Quadro titulo="Por situação">
            <Ranking
              itens={fila.porStatus.map((s) => ({
                nome: rotuloStatus(s.status, "ti").texto,
                total: s.total,
              }))}
              vazio="Nenhum chamado aberto."
            />
          </Quadro>
          <Quadro titulo="Por prioridade">
            <Ranking
              itens={fila.porPrioridade.map((p) => ({
                nome: rotuloPrioridade(p.prioridade),
                total: p.total,
              }))}
              vazio="Nenhum chamado aberto."
              cor={(nome) =>
                ({ Alta: "bg-perigo", Crítica: "bg-perigo", Média: "bg-alerta" })[nome] ??
                "bg-apagado"
              }
            />
          </Quadro>
          <Quadro titulo="Há quanto tempo estão abertos">
            <Ranking
              itens={fila.porIdade.map((f) => ({ nome: f.rotulo, total: f.total }))}
              vazio="Nenhum chamado aberto."
            />
            {fila.maisAntigo ? (
              <p className="text-sm text-texto-suave">
                Mais antigo:{" "}
                <Link
                  href={`/atendimento/${fila.maisAntigo.id}`}
                  className="font-semibold text-primaria underline"
                >
                  #{fila.maisAntigo.id}
                </Link>{" "}
                {fila.maisAntigo.titulo} · há {fila.maisAntigo.dias}{" "}
                {fila.maisAntigo.dias === 1 ? "dia" : "dias"}
              </p>
            ) : null}
          </Quadro>
        </div>
      </Secao>

      <Secao titulo="Volume">
        <Quadro titulo="Abertos e concluídos por dia">
          <GraficoPorDia dias={volume.porDia} />
        </Quadro>
        <div className="grid gap-3 md:grid-cols-3">
          <Quadro titulo="Por categoria">
            <Ranking itens={volume.porCategoria} vazio="Nenhum chamado aberto no período." />
          </Quadro>
          <Quadro titulo="Por sistema">
            <Ranking itens={volume.porSistema} vazio="Nenhum pedido de acesso a sistema." />
          </Quadro>
          <Quadro titulo="Por departamento">
            <Ranking itens={volume.porDepartamento} vazio="Nenhum chamado aberto no período." />
          </Quadro>
        </div>
      </Secao>

      <Secao titulo="Por prioridade">
        <Quadro className="overflow-x-auto p-0">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="text-left text-xs tracking-wider text-texto-suave uppercase">
              <tr className="border-b border-borda">
                <th className="px-4 py-3 font-semibold">Prioridade</th>
                <th className="px-4 py-3 text-right font-semibold">Abertos</th>
                <th className="px-4 py-3 text-right font-semibold">Concluídos</th>
                <th className="px-4 py-3 text-right font-semibold">Até iniciar</th>
                <th className="px-4 py-3 text-right font-semibold">Até concluir</th>
                <th className="px-4 py-3 text-right font-semibold">No prazo</th>
              </tr>
            </thead>
            <tbody>
              {prioridades.map((p) => (
                <tr key={p.prioridade} className="border-b border-borda last:border-0">
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        COR_PRIORIDADE[p.prioridade]?.classe ?? "bg-perigo text-white"
                      }`}
                    >
                      {rotuloPrioridade(p.prioridade)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">{p.abertos}</td>
                  <td className="px-4 py-3 text-right">{p.concluidos}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {formatarHorasUteis(p.tempoMedioIniciar)}
                    {p.tempoTipicoIniciar !== null ? (
                      <span className="block text-xs text-texto-suave">
                        típico {formatarHorasUteis(p.tempoTipicoIniciar)}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {formatarHorasUteis(p.tempoMedioConcluir)}
                    {p.tempoTipicoConcluir !== null ? (
                      <span className="block text-xs text-texto-suave">
                        típico {formatarHorasUteis(p.tempoTipicoConcluir)}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {porcento(p.noPrazo.dentro, p.noPrazo.comPrazo)}
                    {p.noPrazo.comPrazo ? (
                      <span className="block text-xs text-texto-suave">
                        {p.noPrazo.dentro} de {p.noPrazo.comPrazo}
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Quadro>
        <p className="text-xs text-texto-suave">
          Conta a prioridade que o chamado tem hoje. Abertos e concluídos no período; tempos em
          média, com o típico embaixo.
        </p>
      </Secao>

      <Secao titulo="Equipe">
        <Quadro className="overflow-x-auto p-0">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="text-left text-xs tracking-wider text-texto-suave uppercase">
              <tr className="border-b border-borda">
                <th className="px-4 py-3 font-semibold">Técnico</th>
                <th className="px-4 py-3 text-right font-semibold">Concluídos</th>
                <th className="px-4 py-3 text-right font-semibold">Em atendimento agora</th>
                <th className="px-4 py-3 text-right font-semibold">Tempo médio até concluir</th>
                <th className="px-4 py-3 text-right font-semibold">Transferiu</th>
                <th className="px-4 py-3 text-right font-semibold">Recebeu</th>
                <th className="px-4 py-3 text-right font-semibold">Nota média</th>
              </tr>
            </thead>
            <tbody>
              {equipe.map((t) => (
                <tr key={t.id} className="border-b border-borda last:border-0">
                  <td className="px-4 py-3 font-semibold">{t.nome}</td>
                  <td className="px-4 py-3 text-right">{t.concluidos}</td>
                  <td className="px-4 py-3 text-right">{t.emAtendimento}</td>
                  <td className="px-4 py-3 text-right">
                    {formatarHorasUteis(t.tempoMedioConcluir)}
                  </td>
                  <td className="px-4 py-3 text-right">{t.transferenciasFeitas}</td>
                  <td className="px-4 py-3 text-right">{t.transferenciasRecebidas}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {t.notaMedia === null ? (
                      "—"
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <Star aria-hidden="true" className="size-4 fill-amarelo text-amarelo" />
                        <strong>{formatarNota(t.notaMedia)}</strong>
                        <span className="text-texto-suave">({t.avaliacoes})</span>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Quadro>
      </Secao>

      <Secao titulo="Qualidade da solução">
        <div className="grid gap-3 md:grid-cols-3">
          <Numero
            rotulo="Resolvidos sem transferência"
            valor={porcento(qualidade.semTransferencia, qualidade.concluidos)}
            detalhe={`${qualidade.semTransferencia} de ${qualidade.concluidos} concluídos no período`}
          />
          <Numero
            rotulo="Voltaram"
            valor={qualidade.voltaram}
            detalhe={`Abertos como "O problema voltou" · ${porcento(
              qualidade.voltaram,
              qualidade.abertos,
            )} dos abertos`}
          />
          <Numero
            rotulo="Fechados sem resposta"
            valor={qualidade.fechadosSemResposta}
            destaque={qualidade.fechadosSemResposta ? "text-alerta" : ""}
            detalhe={`Concluídos sozinhos após 48 h úteis sem resposta · ${porcento(
              qualidade.fechadosSemResposta,
              qualidade.concluidos,
            )} dos concluídos`}
          />
        </div>
      </Secao>

      <Secao titulo="Prazo e espera">
        <div className="grid gap-3 md:grid-cols-2">
          <Quadro titulo="Concluídos no prazo, por categoria">
            {prazoEspera.porCategoria.length === 0 ? (
              <p className="text-sm text-texto-suave">Nenhum concluído com prazo no período.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {prazoEspera.porCategoria.map((p) => (
                  <li key={p.nome} className="flex flex-col gap-1 text-sm">
                    <span className="flex justify-between gap-2">
                      <span className="min-w-0 truncate">{p.nome}</span>
                      <span>
                        <strong>{porcento(p.noPrazo, p.comPrazo)}</strong>{" "}
                        <span className="text-texto-suave">
                          ({p.noPrazo} de {p.comPrazo})
                        </span>
                      </span>
                    </span>
                    <span className="flex h-2 overflow-hidden rounded-full bg-perigo-suave">
                      <span
                        className="block h-full bg-sucesso"
                        style={{ width: `${(p.noPrazo / p.comPrazo) * 100}%` }}
                      />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Quadro>
          <div className="grid grid-cols-2 gap-3">
            <Numero
              rotulo="Concluídos sem prazo"
              valor={prazoEspera.concluidosSemPrazo}
              detalhe="A TI não definiu prazo"
            />
            <Numero
              rotulo="Em atendimento sem prazo"
              valor={prazoEspera.abertosSemPrazo}
              destaque={prazoEspera.abertosSemPrazo ? "text-alerta" : ""}
              detalhe="Iniciados, ainda sem prazo"
            />
            <Numero
              rotulo="Tempo médio aguardando o usuário"
              valor={formatarHorasUteis(prazoEspera.tempoMedioAguardando)}
              detalhe={`${prazoEspera.chamadosQueAguardaram} chamado(s) aguardaram`}
            />
          </div>
        </div>
        <Quadro titulo="Últimos cancelamentos">
          {prazoEspera.ultimosCancelamentos.length === 0 ? (
            <p className="text-sm text-texto-suave">Nenhum chamado cancelado no período.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-borda">
              {prazoEspera.ultimosCancelamentos.map((c) => (
                <li key={c.id} className="flex flex-col gap-0.5 py-2 text-sm first:pt-0 last:pb-0">
                  <span>
                    <strong>#{c.id}</strong> {c.titulo}
                  </span>
                  <span className="text-texto-suave">
                    “{c.motivo ?? "sem motivo"}” · {formatarDataHora(c.canceladoEm)}
                    {c.porNome ? ` · ${c.porNome}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Quadro>
      </Secao>
    </>
  );
}
