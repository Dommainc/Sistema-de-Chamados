// Leitura do Supabase na camada `real`: erros pelo catálogo e listas lidas em páginas (P-051).
//
// O PostgREST devolve no máximo `max_rows` linhas por consulta (1.000: `supabase/config.toml` e o padrão do
// Supabase hospedado) e corta o resto SEM avisar. Toda lista que pode crescer com o uso passa por `lerTodas`.

import type { PostgrestError } from "@supabase/supabase-js";
import { ErroApp } from "@/lib/erros/catalogo";

/** Igual ao `max_rows` do Supabase: cada página vem inteira. */
export const LINHAS_POR_PAGINA = 1000;
/** Ids por consulta em `.in(...)`: o filtro vai no endereço, que não pode crescer sem limite. */
export const IDS_POR_LOTE = 200;

/** Erro de leitura do Supabase → catálogo (42501 = sem permissão pelo RLS/grant). Nunca a mensagem crua. */
export function erroDeLeitura(erro: PostgrestError): ErroApp {
  if (erro.code === "42501") return new ErroApp("SEM_PERMISSAO");
  if (erro.code === "PGRST301" || erro.message?.includes("JWT"))
    return new ErroApp("SESSAO_EXPIRADA");
  const convertido = new ErroApp("ERRO_INESPERADO");
  console.error(`[${convertido.ref}]`, erro.code);
  return convertido;
}

/** Resultado de uma consulta do Supabase: os dados ou o erro do catálogo. */
export function ler<T>(resultado: { data: T | null; error: PostgrestError | null }): T {
  if (resultado.error) throw erroDeLeitura(resultado.error);
  return resultado.data as T;
}

type Pagina<T> = PromiseLike<{
  data: T[] | null;
  error: PostgrestError | null;
  count?: number | null;
}>;

/**
 * Lê todas as linhas de uma consulta, página por página. `pagina(de, ate)` monta a consulta com
 * `select(..., { count: "exact" })`, uma ordem estável (terminando numa coluna única, ex.: `id`) e `.range(de, ate)`.
 * Para quando chega ao total contado ou quando uma página vem vazia; mesmo que o servidor corte menos que
 * LINHAS_POR_PAGINA, a próxima página começa onde a anterior parou. Com `chave`, linhas repetidas (uma linha nova
 * que empurrou as outras entre uma página e outra) aparecem uma vez só.
 */
export async function lerTodas<T>(
  pagina: (de: number, ate: number) => Pagina<T>,
  chave?: (linha: T) => string | number,
): Promise<T[]> {
  const linhas: T[] = [];
  let lidas = 0;
  let total = Number.POSITIVE_INFINITY;
  while (lidas < total) {
    const resultado = await pagina(lidas, lidas + LINHAS_POR_PAGINA - 1);
    const dados = ler(resultado);
    if (typeof resultado.count === "number") total = resultado.count;
    if (!dados.length) break;
    linhas.push(...dados);
    lidas += dados.length;
  }
  if (!chave) return linhas;
  const vistas = new Set<string | number>();
  return linhas.filter((l) => {
    const k = chave(l);
    if (vistas.has(k)) return false;
    vistas.add(k);
    return true;
  });
}

/** Divide os ids em lotes de IDS_POR_LOTE (para `.in(...)`). */
export function emLotes<T>(itens: readonly T[], tamanho = IDS_POR_LOTE): T[][] {
  const lotes: T[][] = [];
  for (let i = 0; i < itens.length; i += tamanho) lotes.push(itens.slice(i, i + tamanho));
  return lotes;
}
