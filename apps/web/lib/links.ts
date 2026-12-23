/** Pedaço de um texto do chat: texto comum ou endereço (http/https) que vira link. */
export type Trecho =
  { tipo: "texto"; texto: string } | { tipo: "link"; texto: string; url: string };

// Endereço começa com http(s):// ou www. e vai até um espaço ou sinal de "<", ">" ou aspas.
const ENDERECO = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;
// Pontuação colada no fim ("veja https://x.com.") fica fora do link.
const PONTUACAO_FINAL = /[.,;:!?)\]}]+$/;

/** Separa o texto em trechos, marcando os endereços (relatório do Renato: link ia como texto). */
export function separarLinks(texto: string): Trecho[] {
  const trechos: Trecho[] = [];
  let inicio = 0;
  for (const achado of texto.matchAll(ENDERECO)) {
    const bruto = achado[0];
    const sobra = bruto.match(PONTUACAO_FINAL)?.[0] ?? "";
    let endereco = bruto.slice(0, bruto.length - sobra.length);
    // Parêntese fechando só fica no link se houver um abrindo dentro dele (ex.: Wikipedia).
    if (sobra.startsWith(")") && endereco.includes("(")) endereco += ")";
    const posicao = achado.index ?? 0;
    if (posicao > inicio) trechos.push({ tipo: "texto", texto: texto.slice(inicio, posicao) });
    const url = /^https?:\/\//i.test(endereco) ? endereco : `https://${endereco}`;
    trechos.push({ tipo: "link", texto: endereco, url });
    inicio = posicao + endereco.length;
  }
  if (inicio < texto.length) trechos.push({ tipo: "texto", texto: texto.slice(inicio) });
  return trechos;
}
