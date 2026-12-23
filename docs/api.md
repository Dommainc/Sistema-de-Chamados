# API da Central de Chamados (`apps/api`)

FastAPI. Na Vercel fica no mesmo endereço do site, em **`/api`** (`https://<domínio>/api/chamados`… — ADR 0017);
local, em `http://localhost:8000` (sem o prefixo). Documentação interativa (gerada do código, sempre atualizada): **`/docs`** —
local em <http://localhost:8000/docs> (**fechada em produção**). Este arquivo é o resumo para quem vai integrar (a camada `real` do front).

## Regras gerais

- **Só ações passam pela API.** Listas e telas (meus chamados, quadro, conversa, histórico) o front lê **direto do
  Supabase** com a anon key; o RLS filtra ([ADR 0002](adr/0002-modelo-leitura-escrita.md)).
- **Login:** cabeçalho `Authorization: Bearer <token do Supabase>` em todas as rotas, menos `/saude`
  ([ADR 0007](adr/0007-autenticacao-api.md)). Sem token, inválido ou vencido → `SESSAO_EXPIRADA` (401).
- **Perfil inativo** (desligado, ou e-mail fora de `@dommainc.com.br` — migration 0018) → `SEM_PERMISSAO` (403) em
  qualquer rota de chamado.
- **Uma transação por requisição:** chamado + histórico + aviso (`notificacoes`, `pendente`) gravam juntos ou nada
  grava. O aviso no Teams sai depois, pelo bot ([ADR 0003](adr/0003-notificacoes-outbox.md)); falha no Teams nunca
  bloqueia a ação.
- **Datas** em ISO 8601, UTC (`2026-10-06T15:00:00Z`). O front exibe em São Paulo.

## Formato dos erros

Sempre o mesmo corpo, com o texto do catálogo ([`docs/erros.md`](erros.md)), igual no front e na API:

```json
{
  "erro": {
    "codigo": "CAMPO_OBRIGATORIO",
    "mensagem": "Preencha o campo titulo para continuar.",
    "campos": [{ "campo": "titulo", "mensagem": "Preencha o campo titulo para continuar." }]
  }
}
```

- `campos` — só em erro de formulário (um item por campo, na ordem do formulário).
- `ref` — só em `ERRO_INESPERADO` (`ERR-7K2Q`): é o código que o usuário passa para a TI achar no log.
- `detalhe` — só com `AMBIENTE=dev`. **Nunca** em produção (sem SQL, stack trace ou mensagem crua).

| Código | HTTP | Quando |
|---|---|---|
| `SESSAO_EXPIRADA` | 401 | Token ausente, inválido ou vencido |
| `SEM_PERMISSAO` | 403 | Ação de TI feita por solicitante; chamado de outra pessoa; perfil inativo |
| `CHAMADO_NAO_ENCONTRADO` | 404 | Só para a TI. Para o solicitante, número inexistente também é `SEM_PERMISSAO` (não revela quais números existem) |
| `TRANSICAO_INVALIDA` | 409 | Ação que não vale no status atual; chamado encerrado (nada muda depois de concluído/cancelado) |
| `CANCELAMENTO_NAO_PERMITIDO` | 409 | Solicitante tentando cancelar (só a TI cancela — ADR 0011) |
| `CHAMADO_NAO_INICIADO` | 409 | Chamado em `pendente`/`transferido`: TI tentando conversar, fazer nota interna ou definir prazo (ADR 0012). A prioridade pode antes de iniciar (ADR 0020) |
| `CAMPO_OBRIGATORIO` | 422 | Formulário incompleto; mensagem vazia; destino da transferência não é técnico ativo |
| `MOTIVO_OBRIGATORIO` | 422 | Cancelar, transferir ou alterar o prazo sem motivo |
| `PRAZO_INVALIDO` | 422 | Prazo no passado, a mais de 1 ano ou sem fuso |
| `PRAZO_FORA_DO_EXPEDIENTE` | 422 | Prazo em fim de semana, feriado ou fora do expediente (o fim do expediente vale) |
| `AVALIACAO_INDISPONIVEL` | 409 | Avaliar chamado que não está concluído (ADR 0015) |
| `AVALIACAO_JA_ENVIADA` | 409 | Avaliar de novo o mesmo chamado |
| `ANEXO_MUITO_GRANDE` / `ANEXO_TIPO_INVALIDO` | 422 | Arquivo acima de 10 MB ou tipo não aceito (vale o tamanho **real** do arquivo enviado) |
| `UPLOAD_FALHOU` | 502 | Storage fora do ar; arquivo não chegou; upload de outra pessoa |
| `ERRO_INESPERADO` | 500 | Qualquer outra coisa (com `ref`). Corpo acima de 1 MB → mesmo código com **413** |

## Rotas

### Sistema e perfil

| Rota | Quem | O que faz |
|---|---|---|
| `GET /saude` | todos (sem login) | `{status, versao, ambiente, banco}` — usado no monitoramento |
| `GET /me` | logado | Meu perfil: `id, nome, email, departamento, telefone, papel, ativo, cadastro_pendente` |
| `PATCH /me` | logado | Atualiza `departamento` e `telefone` (primeiro acesso). O papel **nunca** muda por aqui |
| `POST /auth/sincronizar` | logado | Logo após o login: define o papel pelo grupo `Central-Chamados-TI` do Entra ([ADR 0004](adr/0004-papeis-entra-id.md)) |

### Abrir chamado

O chamado nasce **sem prazo** (`prazo_sla: null`): quem define é a TI ([ADR 0009](adr/0009-prazo-definido-pela-ti.md)).

**1. Anexos (opcional, um por arquivo)** — `POST /anexos/upload-url`

```json
{ "nome": "print-20261006-090000.png", "mime": "image/png", "tamanho": 48213 }
```
→ `{"upload_id": "temporarios/<meu id>/<uuid>-print-20261006-090000.png", "url": "<URL assinada>"}`.
O navegador envia o arquivo **direto** para a `url` (`PUT`, corpo = arquivo, `Content-Type` = mime), sem passar pela
API (limite de 4,5 MB da Vercel).

**2. Enviar** — `POST /chamados` → **201**

```json
{
  "categoria_id": 2,
  "titulo": "Sem internet na obra",
  "respostas": { "alcance": "Só eu", "local": "Obra Recreio", "descricao": "Roteador piscando" },
  "anexos": [{ "upload_id": "temporarios/...", "nome": "print-20261006-090000.png", "origem": "colado" }]
}
```
→ `{id, titulo, status: "pendente", responsavel_id: null, prazo_sla: null, criado_em, atualizado_em}`.
A API confere cada arquivo no Storage (existe, é meu, tamanho e tipo reais), move para `chamados/{id}/...`, grava o
histórico `criado` e avisa o solicitante e a TI. `respostas` segue as chaves de `campos_form` da categoria.

### Ações sobre o chamado

Todas respondem com o chamado atualizado (`{id, titulo, status, responsavel_id, prazo_sla, ...}`) e gravam histórico +
aviso. Regras completas em [`docs/status.md`](status.md).

| Rota | Quem | Corpo | Resultado |
|---|---|---|---|
| `GET /chamados/{id}/acoes` | quem vê o chamado | — | `{"acoes": ["assumir", ...]}` — os botões que o front deve mostrar |
| `POST /chamados/{id}/assumir` | TI | — | `em_andamento`, responsável = eu |
| `POST /chamados/{id}/concluir` | TI | — | `concluido` (final; mesmo sem resposta do solicitante) |
| `POST /chamados/{id}/transferir` | TI | `{"destino_id": "<uuid>", "motivo": "..."}` | `transferido`; o destino precisa assumir |
| `POST /chamados/{id}/cancelar` | TI (solicitante → `CANCELAMENTO_NAO_PERMITIDO`) | `{"motivo": "..."}` | `cancelado` |

O motivo da transferência vai para o histórico **só da TI** (aparece na linha do tempo da TI). Sem rotas de aguardar,
retomar e devolver à fila ([ADR 0014](adr/0014-sem-aguardar-retomar-e-devolver.md)): aguardando usuário é só automático.

### Prioridade (TI)

`POST /chamados/{id}/prioridade` `{ "prioridade": "alta" | "media" | "baixa" }` → chamado atualizado (ADR 0012).
Só TI, depois de iniciar (`CHAMADO_NAO_INICIADO`), não encerrado (`TRANSICAO_INVALIDA`). Histórico **interno**
(`prioridade_alterada`); o solicitante não vê nem é avisado. Mesma prioridade → nada muda.

### Avaliação (pesquisa de satisfação)

`POST /chamados/{id}/avaliacao` `{ "nota": 1-5, "comentario": "..." }` → `201` com a avaliação
([ADR 0015](adr/0015-pesquisa-de-satisfacao.md)).

- Só o **solicitante** do chamado (`SEM_PERMISSAO`), só **concluído** (`AVALIACAO_INDISPONIVEL`), uma vez
  (`AVALIACAO_JA_ENVIADA`). Nota fora de 1–5 → 422.
- Nota 1 ou 2 sem texto → `CAMPO_OBRIGATORIO` com `campos: [{campo: "comentario"}]`.
- Grava `avaliacoes` + `historico` `avaliado` (público, `detalhe.nota`) na mesma transação. O front lê as avaliações
  direto da tabela (RLS: a própria ou TI).

### Prazo (definido pela TI)

`POST /chamados/{id}/prazo` → chamado atualizado ([ADR 0009](adr/0009-prazo-definido-pela-ti.md))

```json
{ "prazo": "2026-10-08T21:00:00Z", "motivo": "Aguardando a peça" }
```

- Só **TI**, depois de iniciar (`CHAMADO_NAO_INICIADO`); chamado não encerrado (`TRANSICAO_INVALIDA`); `prazo` com fuso, no futuro e até 1 ano (`PRAZO_INVALIDO`); em dia útil, dentro do expediente — o fim vale (`PRAZO_FORA_DO_EXPEDIENTE`).
- 1ª definição: `motivo` opcional. **Alterar** um prazo já definido: `motivo` obrigatório (`MOTIVO_OBRIGATORIO`).
- Grava `historico` `prazo_definido` (público: o solicitante vê a nova data e o motivo) e avisa o solicitante.

### Conversa e notas internas

`POST /chamados/{id}/mensagens` → **201** `{id, criado_em}`

```json
{ "conteudo": "Consegue testar agora?", "interna": false, "anexos": [] }
```

- `interna: true` = **nota interna** (só TI; solicitante → `SEM_PERMISSAO`). Não gera aviso. Na tela da TI aparece na
  mesma linha do tempo da conversa, em destaque (layout novo).
- TI mandando mensagem (conversa **ou** nota interna) antes de iniciar (`pendente`/`transferido`) → `CHAMADO_NAO_INICIADO`.
- Automações por tempo (2 h úteis → `aguardando_usuario`; 24 h úteis → aviso no chat) rodam **no banco** (pg_cron), não na API — ADR 0011.
- Resposta do solicitante com o chamado em `aguardando_usuario` → volta sozinho para `em_andamento` (histórico sem
  autor) e avisa o técnico responsável.
- Texto vazio sem anexo → `CAMPO_OBRIGATORIO` (`conteudo`). Chamado encerrado → `TRANSICAO_INVALIDA`.

`POST /chamados/{id}/lido` → **204**. Marca a conversa como lida até a última mensagem que **eu** posso ver (contador
de não lidas).

### Baixar anexo

`GET /anexos/{anexo_id}/url` → `{"url": "<URL assinada, vale 60 s>"}`. Só se eu posso ver o anexo: anexo de nota
interna nunca abre para o solicitante.

### Configurações (só TI — [ADR 0022](adr/0022-configuracoes-pela-tela.md))

Todas conferem `app.eh_ti()` (solicitante → `SEM_PERMISSAO`), gravam como `central_api` e registram uma linha em
`config_alteracoes` na mesma transação. Sem mudança de fato, nada é gravado. A leitura é direta do Supabase.

| Rota | Corpo | O que faz |
|---|---|---|
| `PATCH /configuracoes/campos/{id}/opcoes` | `{opcoes: [{nome, cor?, antigo?}]}` | Lista inteira de uma pergunta de seleção, na ordem nova. `antigo` = nome anterior (renomear). Renomear Sienge/CVCRM leva o `mostrar_se` do módulo junto. Erros: `NOME_DUPLICADO`, `OPCOES_VAZIAS`, `OPCAO_COM_PERGUNTAS`, `TEXTO_LONGO_DEMAIS`, `CAMPO_OBRIGATORIO` (cor fora da paleta) |
| `POST /configuracoes/assuntos` | `{nome, nome_curto, descricao, icone, exemplo_assunto?}` | Assunto novo (já com a pergunta de descrição). `NOME_DUPLICADO` |
| `PATCH /configuracoes/assuntos/{id}` | `{nome?, nome_curto?, descricao?, icone?, exemplo_assunto?, ativo?}` | Editar, desativar ou reativar. `exemplo_assunto` (até 100; o "Ex.:", aspas e ponto final saem; vazio = sem exemplo — migration 0039) |
| `POST /configuracoes/assuntos/ordem` | `{ids: [...]}` | Ordem da tela inicial (10, 20, 30...) |
| `POST /configuracoes/respostas-prontas` | `{titulo, texto}` | Resposta nova. `NOME_DUPLICADO` (título) |
| `PATCH /configuracoes/respostas-prontas/{id}` | `{titulo?, texto?, ativo?}` | Editar, desativar ou reativar |
| `POST /configuracoes/respostas-prontas/ordem` | `{ids: [...]}` | Ordem no chat |
| `POST /configuracoes/feriados` | `{data, nome, escopo}` | Feriado novo; data com feriado ativo → `FERIADO_DUPLICADO`; desativado → reativa |
| `PATCH /configuracoes/feriados/{data}` | `{nome?, ativo?}` | Renomear, desativar ou reativar |
| `PATCH /configuracoes/expediente` | `{inicio: "08:00", fim: "20:00"}` | Expediente (HH:MM). `EXPEDIENTE_INVALIDO` se o fim não for depois do início |

Resposta: `{ok: true}` (opções: `{id, opcoes, cores}`).

## Testes

- `tests/rotas/` — todas as rotas com repositório e Storage em memória ([ADR 0008](adr/0008-repositorio-da-api.md)),
  incluindo solicitante tentando cada ação da TI e mexendo no chamado de outra pessoa.
- `tests/integracao/` (marca `banco`) — contra um Supabase de verdade; roda no job `banco` do CI.
