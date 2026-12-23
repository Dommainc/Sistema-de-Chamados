// Tipos do domínio, espelhando as tabelas de supabase/migrations (status: ADR 0005).

export type Papel = "solicitante" | "ti";

export const STATUS = [
  "pendente",
  "em_andamento",
  "aguardando_usuario",
  "transferido",
  "concluido",
  "cancelado",
] as const;
export type StatusChamado = (typeof STATUS)[number];

export const STATUS_ENCERRADOS: readonly StatusChamado[] = ["concluido", "cancelado"];

export type Prioridade = "baixa" | "media" | "alta" | "critica";

/** Prioridades que a TI escolhe na Fase 1 (ADR 0012). "critica" existe no banco, sem uso. */
export const PRIORIDADES_DA_TI = ["alta", "media", "baixa"] as const;
export type PrioridadeDaTi = (typeof PRIORIDADES_DA_TI)[number];

/** Pendente ou transferido: a TI só pode iniciar ou cancelar (ADR 0012). */
export function naoIniciado(status: StatusChamado): boolean {
  return status === "pendente" || status === "transferido";
}

/** Paleta fixa das cores de opção (campos_form.cores — migration 0022; tokens sis-* do globals.css). */
export const CORES_PALETA = [
  "vermelho",
  "vermelho-claro",
  "vermelho-escuro",
  "verde-claro",
  "azul-claro",
  "azul-escuro",
  "roxo",
  "cinza",
  "verde",
  "verde-escuro",
  "verde-agua",
  "oliva",
  "azul",
  "indigo",
  "magenta",
  "marrom",
  "grafite",
  "laranja",
  "mostarda",
  "ciano",
  "lilas",
  "rosa",
  "laranja-claro",
  "areia",
  "amarelo",
] as const;
export type CorPaleta = (typeof CORES_PALETA)[number];

export type TipoCampo =
  "texto" | "texto_longo" | "numero" | "data" | "selecao" | "multipla_selecao" | "sim_nao";

export interface Perfil {
  id: string;
  nome: string;
  email: string;
  departamento: string | null;
  telefone: string | null;
  papel: Papel;
  ativo: boolean;
}

export interface Categoria {
  id: number;
  nome: string;
  /** Nome exibido no portal do solicitante (docs/ui-ux.md). */
  nomeCurto: string;
  /** Ícone lucide em kebab-case (ex.: "key-round"). */
  icone: string;
  descricao: string;
  /** Exemplo abaixo do campo "Assunto" ao abrir chamado, sem o "Ex.:" (migration 0039); "" = sem exemplo. */
  exemploAssunto: string;
  slaHoras: number;
  ordem: number;
}

export interface CampoForm {
  id: number;
  categoriaId: number;
  chave: string;
  label: string;
  tipo: TipoCampo;
  obrigatorio: boolean;
  opcoes: string[];
  /** Cor de cada opção (ex.: sistemas da empresa); opção sem cor = sem marcador. */
  cores: Partial<Record<string, CorPaleta>>;
  ajuda: string | null;
  ordem: number;
  /** Só aparece se outro campo tiver este valor (migration 0031). Ausente/nulo = sempre aparece. */
  mostrarSe?: { campo: string; igual: string } | null;
}

/** Pesquisa de satisfação (tabela avaliacoes, migration 0024 — ADR 0015). */
export interface Avaliacao {
  chamadoId: number;
  avaliadorId: string;
  /** 1 a 5 estrelas. */
  nota: number;
  /** Obrigatório com nota 1 ou 2. */
  comentario: string | null;
  criadoEm: string;
}

/** Nota 1 ou 2 exige o texto ("Conte o que podemos melhorar"). */
export const NOTA_EXIGE_TEXTO = 2;

/** Resposta pronta do chat (tabela respostas_prontas, só TI). "{nome}" = primeiro nome do solicitante. */
export interface RespostaPronta {
  id: number;
  titulo: string;
  texto: string;
  ordem: number;
}

/** Valor de uma resposta do formulário dinâmico (indexada por campos_form.chave). */
export type ValorResposta = string | string[] | boolean | number;

export interface Chamado {
  id: number;
  titulo: string;
  categoriaId: number;
  solicitanteId: string;
  responsavelId: string | null;
  status: StatusChamado;
  prioridade: Prioridade;
  respostasForm: Record<string, ValorResposta>;
  /** Definido por um técnico (docs/adr/0009); null = ainda sem prazo. */
  prazoSla: string | null;
  criadoEm: string;
  atualizadoEm: string;
  concluidoEm: string | null;
  canceladoEm: string | null;
  motivoCancelamento: string | null;
  /** "O problema voltou" (migration 0033): chamado concluído que este continua. */
  continuacaoDe?: number | null;
  /** Desde quando o prazo está pausado (em "aguardando_usuario" — ADR 0021); nulo fora da espera. */
  pausadoEm?: string | null;
}

export type OrigemAnexo = "upload" | "colado";

/** Registro de public.anexos. O arquivo fica no Storage (simulada: IndexedDB). */
export interface Anexo {
  id: string;
  chamadoId: number;
  /** Nulo = anexado na abertura do chamado. */
  mensagemId: number | null;
  nome: string;
  mime: string;
  tamanho: number;
  origem: OrigemAnexo;
  enviadoPor: string;
  criadoEm: string;
}

/** Registro de public.historico (somente inserção). */
export interface EventoHistorico {
  id: number;
  chamadoId: number;
  /** Nulo = ação automática do sistema. */
  autorId: string | null;
  acao: string;
  de: string | null;
  para: string | null;
  detalhe: Record<string, string>;
  /** false = só a TI vê. */
  publico: boolean;
  criadoEm: string;
}

/** Registro de public.mensagens (chat). */
export interface Mensagem {
  id: number;
  chamadoId: number;
  /** Nulo = mensagem automática do sistema (aviso de inatividade — ADR 0011). */
  autorId: string | null;
  conteudo: string;
  /** true = nota interna, só a TI vê. */
  interna: boolean;
  criadoEm: string;
}

/** Registro de public.chamado_leituras: até quando a conversa foi lida. */
export interface Leitura {
  chamadoId: number;
  profileId: string;
  lidoAte: string;
}

export type TipoNotificacao =
  | "chamado_aberto"
  | "chamado_assumido"
  | "chamado_transferido"
  | "prazo_definido"
  | "aviso_inatividade"
  | "lembrete_resposta"
  | "status_alterado"
  | "nova_mensagem";

/** Registro de public.notificacoes (outbox do Teams, ADR 0003). O envio é na etapa 1E. */
export interface Notificacao {
  id: number;
  chamadoId: number;
  destinatarioId: string;
  tipo: TipoNotificacao;
  payload: Record<string, string>;
  status: "pendente" | "enviada" | "falhou";
  criadoEm: string;
}

export function estaEncerrado(status: StatusChamado): boolean {
  return STATUS_ENCERRADOS.includes(status);
}
