// Contrato da camada de dados (ADR 0006). As telas só conhecem esta interface;
// a implementação "simulada" (agora) e a "real" (Supabase + API, depois da 1A-2) a cumprem.
// Erros: toda falha é um ErroApp do catálogo (lib/erros/catalogo.ts).

import type { PeriodoAtendimento } from "@/lib/tempoAtendimento";
import type { ModoFonteDados } from "@/lib/dados/config";
import type { AcaoChamado, DadosAcao } from "@/lib/dominio/estados";
import type { Tema } from "@/lib/tema";
import type {
  Anexo,
  Avaliacao,
  CampoForm,
  Categoria,
  CorPaleta,
  Chamado,
  EventoHistorico,
  Mensagem,
  OrigemAnexo,
  Papel,
  Perfil,
  PrioridadeDaTi,
  RespostaPronta,
} from "@/lib/dominio/tipos";

/**
 * Dados brutos do Dashboard (ADR 0013): chamados abertos agora ou que mexeram no período, o histórico
 * deles e o expediente (para contar horas úteis). O cálculo fica em lib/metricas.ts.
 */
export interface DadosMetricas {
  chamados: Chamado[];
  historico: EventoHistorico[];
  /** Avaliações desses chamados (ADR 0015). */
  avaliacoes: Avaliacao[];
  expediente: { inicio: string; fim: string; feriados: string[] };
}

/**
 * Timer dos chamados (relatório do Renato): períodos em "Em atendimento" de cada chamado pedido e o expediente
 * (para contar em horas úteis). O cálculo fica em lib/tempoAtendimento.ts.
 */
export interface TemposDeAtendimento {
  periodos: Record<number, PeriodoAtendimento[]>;
  expediente: { inicio: string; fim: string; feriados: string[] };
}

/** Sistema da empresa (opção do campo "Qual sistema?") com a cor guardada no banco. */
export interface OpcaoSistema {
  nome: string;
  cor: CorPaleta | null;
}

// ------------------------------------------------------------------ Configurações (ADR 0022)

/** Assunto (categoria) como a tela de Configurações vê: inclusive os desativados. */
export interface AssuntoConfig extends Categoria {
  ativo: boolean;
}

/** Pergunta de opções (seleção) que a TI pode editar: sistemas, módulos, itens, programas. */
export interface CampoOpcoesConfig {
  id: number;
  categoriaId: number;
  chave: string;
  label: string;
  opcoes: string[];
  cores: Partial<Record<string, CorPaleta>>;
  /** Opções que abrem outra pergunta (ex.: Sienge → módulo): não podem sair da lista. */
  travadas: string[];
}

/** Uma linha da lista editada. `antigo` = nome que tinha (renomear); null = opção nova. */
export interface OpcaoEditada {
  nome: string;
  cor: CorPaleta | null;
  antigo: string | null;
}

export interface RespostaProntaConfig extends RespostaPronta {
  ativo: boolean;
}

export type EscopoFeriado = "nacional" | "estadual" | "municipal" | "ponto_facultativo";

export interface FeriadoConfig {
  /** "AAAA-MM-DD" */
  data: string;
  nome: string;
  escopo: EscopoFeriado;
  ativo: boolean;
}

export type AreaConfig =
  "formularios" | "assuntos" | "respostas_prontas" | "feriados" | "expediente";

/** Uma linha de "Últimas alterações" (tabela config_alteracoes). */
export interface AlteracaoConfig {
  id: number;
  area: AreaConfig;
  resumo: string;
  autorId: string;
  criadoEm: string;
}

export interface DadosConfiguracoes {
  assuntos: AssuntoConfig[];
  campos: CampoOpcoesConfig[];
  respostas: RespostaProntaConfig[];
  feriados: FeriadoConfig[];
  expediente: { inicio: string; fim: string };
  /** As mais recentes primeiro. */
  alteracoes: AlteracaoConfig[];
}

export interface DadosAssunto {
  nome: string;
  nomeCurto: string;
  descricao: string;
  /** Exemplo do campo "Assunto" (sem "Ex.:"); "" = sem exemplo. */
  exemploAssunto: string;
  icone: string;
}

export interface DadosRespostaPronta {
  titulo: string;
  texto: string;
}

/** Quantas alterações a tela mostra. */
export const ALTERACOES_NA_TELA = 30;

/** O mínimo que a sessão sabe do usuário (o restante vem de obterMeuPerfil). */
export interface UsuarioSessao {
  id: string;
  nome: string;
  papel: Papel;
}

/** Dados de exibição de qualquer colaborador (view perfis_publicos: sem contato). */
export interface PerfilPublico {
  id: string;
  nome: string;
  departamento: string | null;
  papel: Papel;
}

/**
 * Escopo da listagem. Como no RLS, o solicitante só recebe os próprios chamados
 * em qualquer escopo.
 */
export type EscopoChamados = "meus" | "fila" | "meus_atendimentos" | "todos";

export interface FiltroChamados {
  escopo: EscopoChamados;
  /** true = só concluídos/cancelados; false = só em andamento; omitido = todos. */
  encerrados?: boolean;
}

export interface Contadores {
  /** Pendentes (sem responsável). */
  fila: number;
  /** Não encerrados com responsável = eu. */
  meusAtendimentos: number;
  /** Não encerrados com prazo vencido. */
  vencidos: number;
}

export interface DadosPrimeiroAcesso {
  departamento: string;
  telefone: string | null;
}

/** Arquivo escolhido ou colado, ainda não enviado. */
export interface ArquivoNovo {
  arquivo: Blob;
  nome: string;
  mime: string;
  tamanho: number;
  origem: OrigemAnexo;
}

export interface DadosNovoChamado {
  categoriaId: number;
  /** "Assunto". */
  titulo: string;
  /** Respostas brutas do formulário, por campos_form.chave (validadas na criação). */
  respostas: Record<string, unknown>;
  anexos: ArquivoNovo[];
  /** "O problema voltou": número do chamado CONCLUÍDO da própria pessoa que este continua. */
  continuacaoDe?: number;
}

/** Linha do quadro da TI (view `chamados_quadro`, migration 0020): o chamado + o que o cartão precisa. */
export interface ChamadoQuadro extends Chamado {
  /** Quem fez a última transferência (selo "por Thiago"); null se nunca foi transferido. */
  transferidoPorId: string | null;
  /** Mensagens de outras pessoas que EU ainda não li. */
  naoLidas: number;
}

/** Uma página de "Ver encerrados" (view `chamados_encerrados`). */
export interface PaginaEncerrados {
  itens: Chamado[];
  /** Total de encerrados (para "Mostrando 1–20 de 57"). */
  total: number;
}

/** Quantos encerrados por página. */
export const ENCERRADOS_POR_PAGINA = 20;

export interface ChamadoCriado {
  id: number;
}

export interface NovaMensagem {
  chamadoId: number;
  conteudo: string;
  /** Nota interna (só a TI vê). Solicitante → SEM_PERMISSAO. */
  interna?: boolean;
  anexos: ArquivoNovo[];
}

export interface FonteDeDados {
  readonly modo: ModoFonteDados;

  obterMeuPerfil(): Promise<Perfil>;
  /** Só departamento e telefone (o papel nunca é editável). */
  atualizarMeuPerfil(dados: DadosPrimeiroAcesso): Promise<Perfil>;
  /** Tela clara ou escura (botão ☀/🌙): guarda no perfil para valer no próximo login (migration 0025). */
  salvarTema(tema: Tema): Promise<void>;
  listarPerfisPublicos(): Promise<PerfilPublico[]>;
  /** Perfil com contato (e-mail, telefone). TI lê todos; cada um lê o próprio (policy profiles_leitura). */
  obterPerfilCompleto(perfilId: string): Promise<Perfil>;

  listarCategorias(): Promise<Categoria[]>;
  listarCamposForm(categoriaId: number): Promise<CampoForm[]>;
  /** Opções do campo "Qual sistema?" com as cores (campos_form.cores), na ordem do formulário. */
  listarSistemas(): Promise<OpcaoSistema[]>;
  /** Timer dos chamados: períodos em atendimento + expediente. Só TI. */
  listarTemposDeAtendimento(chamadoIds: number[]): Promise<TemposDeAtendimento>;
  /**
   * Dashboard (só TI — RLS): chamados abertos agora + os que foram abertos, concluídos ou cancelados
   * entre `inicio` (inclusive) e `fim` (exclusivo), com o histórico deles. Solicitante: SEM_PERMISSAO.
   */
  listarDadosMetricas(inicio: string, fim: string): Promise<DadosMetricas>;
  /** Só TI: os últimos chamados de um solicitante, sem o atual (painel "Outros chamados de..."). */
  listarChamadosDoSolicitante(solicitanteId: string, excetoId: number): Promise<Chamado[]>;

  /**
   * POST /chamados/{id}/avaliacao (ADR 0015): o solicitante avalia o próprio chamado CONCLUÍDO, uma vez.
   * Erros: AVALIACAO_INDISPONIVEL, AVALIACAO_JA_ENVIADA, CAMPO_OBRIGATORIO (texto com nota 1 ou 2), SEM_PERMISSAO.
   */
  avaliarChamado(chamadoId: number, nota: number, comentario?: string): Promise<Avaliacao>;
  /** Avaliação do chamado (RLS: a própria ou TI); nula se ainda não avaliado. */
  obterAvaliacao(chamadoId: number): Promise<Avaliacao | null>;
  /** Avaliações visíveis (TI: todas; solicitante: as próprias), da mais recente para a mais antiga. */
  listarAvaliacoes(): Promise<Avaliacao[]>;
  /** Respostas prontas do chat (tabela respostas_prontas). Só a TI recebe; solicitante: lista vazia (RLS). */
  listarRespostasProntas(): Promise<RespostaPronta[]>;

  /**
   * Abre o chamado (POST /chamados). Erros: CAMPO_OBRIGATORIO (com `campos`),
   * ANEXO_MUITO_GRANDE, ANEXO_TIPO_INVALIDO, UPLOAD_FALHOU.
   */
  criarChamado(dados: DadosNovoChamado): Promise<ChamadoCriado>;

  listarChamados(filtro: FiltroChamados): Promise<Chamado[]>;
  /**
   * Quadro da TI numa consulta só (view `chamados_quadro`): abertos + encerrados dos últimos 7 dias,
   * já com quem transferiu e quantas mensagens eu não li.
   */
  listarQuadro(): Promise<ChamadoQuadro[]>;
  /** "Ver encerrados", do mais recente ao mais antigo, paginado (página começa em 1). */
  listarEncerrados(pagina: number): Promise<PaginaEncerrados>;
  /** SEM_PERMISSAO se não puder ver; CHAMADO_NAO_ENCONTRADO só para a TI. */
  obterChamado(id: number): Promise<Chamado>;
  obterContadores(): Promise<Contadores>;

  /** Conversa do chamado. Solicitante nunca recebe notas internas (RLS). */
  listarMensagens(chamadoId: number): Promise<Mensagem[]>;
  /** Linha do tempo. Solicitante só recebe eventos públicos (RLS). */
  listarHistorico(chamadoId: number): Promise<EventoHistorico[]>;
  /** Anexos visíveis (os de nota interna não chegam ao solicitante). */
  listarAnexos(chamadoId: number): Promise<Anexo[]>;
  /** URL temporária para ver/baixar o arquivo; nulo se o arquivo não estiver disponível. */
  abrirAnexo(anexoId: string): Promise<string | null>;
  /**
   * POST /chamados/{id}/mensagens. Erros: CAMPO_OBRIGATORIO (sem texto nem anexo),
   * TRANSICAO_INVALIDA (encerrado), SEM_PERMISSAO, MENSAGEM_NAO_ENVIADA (falha de envio).
   * Resposta do solicitante em aguardando_usuario volta o chamado para em_andamento.
   */
  enviarMensagem(dados: NovaMensagem): Promise<Mensagem>;
  /** Marca a conversa como lida por mim (tabela chamado_leituras). */
  marcarComoLido(chamadoId: number): Promise<void>;
  /**
   * Até quando o SOLICITANTE leu a conversa ("visto" ✓✓ nos balões da TI — migration 0026). Só TI;
   * para o solicitante, ou se ele nunca abriu, devolve null.
   */
  lidoPeloSolicitanteAte(chamadoId: number, solicitanteId: string): Promise<string | null>;
  /** Números dos meus chamados com mensagem da TI ainda não lida ("• Nova mensagem"). */
  listarNaoLidos(): Promise<number[]>;
  /** Quantas mensagens não lidas cada chamado tem (contador 💬 dos cartões da TI). */
  contarNaoLidas(): Promise<Record<number, number>>;

  /**
   * Ação da máquina de estados (POST /chamados/{id}/assumir, /transferir, /status...).
   * Grava histórico e notificação pendente na mesma operação. Erros do catálogo
   * (TRANSICAO_INVALIDA, MOTIVO_OBRIGATORIO, SEM_PERMISSAO, CAMPO_OBRIGATORIO...).
   */
  executarAcao(chamadoId: number, acao: AcaoChamado, dados?: DadosAcao): Promise<Chamado>;
  /**
   * POST /chamados/{id}/prazo (docs/adr/0009). Só TI; chamado não encerrado; data e hora no futuro
   * (até 1 ano). 1ª vez sem motivo; ALTERAR exige motivo. Avisa o solicitante.
   * Erros: SEM_PERMISSAO, TRANSICAO_INVALIDA, PRAZO_INVALIDO, MOTIVO_OBRIGATORIO.
   */
  definirPrazo(chamadoId: number, prazo: string, motivo?: string): Promise<Chamado>;
  /**
   * POST /chamados/{id}/prioridade (ADR 0012). Só TI, depois de iniciar; histórico interno, sem aviso.
   * Erros: SEM_PERMISSAO, TRANSICAO_INVALIDA (encerrado), CHAMADO_NAO_INICIADO.
   */
  definirPrioridade(chamadoId: number, prioridade: PrioridadeDaTi): Promise<Chamado>;
  /** Primeiro da coluna Novos sem responsável: prazo mais próximo; sem prazo, o mais antigo. Só TI. */
  proximoDaFila(): Promise<Chamado | null>;

  // ---------------------------------------------------------------- Configurações (só TI — ADR 0022)
  /** Tudo o que a tela de Configurações mostra, inclusive o que está desativado. Solicitante: SEM_PERMISSAO. */
  obterConfiguracoes(): Promise<DadosConfiguracoes>;
  /**
   * PATCH /configuracoes/campos/{id}/opcoes: a lista inteira, na ordem nova.
   * Erros: NOME_DUPLICADO, OPCOES_VAZIAS, OPCAO_COM_PERGUNTAS, CAMPO_OBRIGATORIO, SEM_PERMISSAO.
   */
  salvarOpcoes(campoId: number, opcoes: OpcaoEditada[]): Promise<void>;
  /** Erros: NOME_DUPLICADO, CAMPO_OBRIGATORIO. O assunto novo já vem com a pergunta de descrição. */
  criarAssunto(dados: DadosAssunto): Promise<void>;
  editarAssunto(id: number, dados: Partial<DadosAssunto> & { ativo?: boolean }): Promise<void>;
  ordenarAssuntos(ids: number[]): Promise<void>;
  /** Erros: NOME_DUPLICADO (título), CAMPO_OBRIGATORIO. */
  criarRespostaPronta(dados: DadosRespostaPronta): Promise<void>;
  editarRespostaPronta(
    id: number,
    dados: Partial<DadosRespostaPronta> & { ativo?: boolean },
  ): Promise<void>;
  ordenarRespostasProntas(ids: number[]): Promise<void>;
  /** Data já com feriado ativo → FERIADO_DUPLICADO; desativado → reativa com o nome novo. */
  criarFeriado(dados: Omit<FeriadoConfig, "ativo">): Promise<void>;
  editarFeriado(data: string, dados: { nome?: string; ativo?: boolean }): Promise<void>;
  /** "HH:MM". Erro: EXPEDIENTE_INVALIDO (fim antes do início). */
  salvarExpediente(inicio: string, fim: string): Promise<void>;

  /** Avisa quando os dados mudarem (simula o Realtime). Devolve a função para cancelar. */
  aoMudar(callback: () => void): () => void;
}
