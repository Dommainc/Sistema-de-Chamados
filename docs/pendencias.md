# Pendências, problemas conhecidos e decisões em aberto

Lista viva. **Toda sessão** que encontrar um problema ou resolver um item atualiza este arquivo (regra no `CLAUDE.md`).

- Código `P-NNN` sequencial, nunca reaproveitado. Item resolvido vai para **Resolvidas**, com data e como foi resolvido.
- **Tipo:** `ambiente` · `regra` (decisão de negócio, precisa do dono do projeto) · `banco` · `api` · `web` · `docs`.
- **Gravidade:** 🔴 bloqueia o próximo passo · 🟡 resolver antes do go-live · ⚪ melhoria.
- Pendências externas (Entra ID, projetos Supabase, bot) continuam em `docs/fases/STATUS.md`.

## Abertas

| Código | Gravidade | Tipo | Descrição | Onde resolver |
|---|---|---|---|---|
| P-051 | 🟡 | ambiente | **Listas do relatório do Renato no Painel do dev** (decisão do dono, 2026-12-23: pelo Painel, sem migration): em Painel → Formulários, tirar Microsoft, Paytrack, Hinc e Quickin de "Qual sistema?" e incluir Carregador de notebook, Mouse, Monitor / Tela, Roteador, Firewall e Ponto eletrônico em "O que é?" de Infraestrutura (mesma ordem do `seed.sql`). Antes, `db push` da migration 0039. O `seed.sql` já está certo para o prod. | TI (Painel) |
| P-049 | ⚪ | regra | **Relatório do Renato (21/12/2026), entregas 2 e 3**: (a) cadastro — tirar Microsoft da lista de sistemas de Acessos (fica só o assunto Microsoft), exemplo do Assunto por categoria, tirar Hinc/Paytrack/Quickin, incluir Ponto eletrônico, Firewall, Roteador, Mouse, Tela/Monitor e Carregador em Infraestrutura (pelo Painel ou migration); (b) aviso de prazo vencendo no Teams (o tipo `prazo_proximo` existe na migration 0008, mas nada o gera) — falta a antecedência; (c) motivo ao trocar prioridade; (d) timer por chamado (tempo automático do status × iniciar/pausar por técnico); (e) e-mail com resumo pronto (`mailto:`, sem integração); (f) nova ordem do guia "Como pedir ajuda". | Dono + Renato |
| P-048 | 🟡 | ambiente | **Expediente 13h–20h no Painel** (visto no Dashboard do relatório do Renato, 21/12/2026): o padrão é 8h–20h; o início foi trocado para 13h, provavelmente em teste. Muda horas úteis, automações (2 h, 12 h, 24 h, 48 h) e agora também os prazos aceitos. Conferir em Painel → Feriados e expediente ("Últimas alterações" mostra quem mudou). | Dono (Painel) |
| P-047 | 🟡 | ambiente | **Site publicado antes da migration** (2026-10-18 a 20): o código novo foi para a Vercel antes do `db push`, e por dois dias a TI viu "não conseguimos abrir o chamado" (coluna `continuacao_de` ainda não existia). Solução: ligar as migrations automáticas (`.github/workflows/migrations.yml`, `go-live.md` §9 — secrets `SUPABASE_ACCESS_TOKEN`/`SUPABASE_DB_PASSWORD` e a variável `SUPABASE_DEV_PROJECT_ID`) para o banco ser atualizado no mesmo push. Até lá: rodar o `db push` **antes** de mandar código que use coluna nova. | Dono (GitHub) |
| P-046 | 🔴 | ambiente | **Plano Free do Supabase em uso real**: o projeto é pausado após 7 dias sem uso e **não tem backup automático**. Antes de a empresa toda usar: assinar o Pro (P-022) ou, no mínimo, fazer cópia do banco toda semana (`runbooks/restaurar-backup.md`). | Dono + diretoria, antes do go-live |
| P-045 | 🟡 | ambiente | **Publicar o app do Teams para todos** (ADR 0018). O bot já funciona (registro pelo Portal do Desenvolvedor, variáveis na Vercel, Vault no Supabase; testado pelo dono em 2026-10-16). Falta: admin do Teams subir o pacote "Portal de Chamados" e instalar pela política de configuração; trocar o nome do bot no dev.botframework.com. | Admin do Teams, na virada |
| P-044 | ⚪ | regra | **Escalonamento N1 → N2 → N3 com "bater ponto"** (ideia do Renato, 2026-10-09): o bot avisa N1, depois N2 e N3 quando o chamado atrasa; o ponto diz quem está disponível. Proposta e decisões em aberto em [ideias/escalonamento-n1-n2-n3.md](ideias/escalonamento-n1-n2-n3.md). **Não implantar** até o dono e o Renato decidirem. | Dono + Renato |
| P-043 | ⚪ | regra | **Base de conhecimento** — adiada pelo dono (2026-10-09), retomar depois. Ideias já combinadas: exportação única do SharePoint em Excel (não é integração; **nunca no repositório, que é público**) para o raio-x dos problemas mais comuns; artigos no modelo Problema · O que pedir ao usuário · Como resolver · Como confirmar · Quem acionar, escritos a partir de manuais/prints/entrevista e **revisados pela TI** (o histórico só diz "solicitação aprovada"); para sistemas internos (CVCRM, Sienge...), o artigo do solicitante é "o que mandar para resolver de primeira" e o da TI é o procedimento interno; campo **"Como foi resolvido?"** ao concluir (+ "Sugerir para a base") para a base crescer sozinha. | Quando o dono retomar |
| P-041 | 🟡 | regra | **Departamento em lista** (ajuste do Renato, 2026-10-08): falta a **lista de setores do RH** (incluindo as obras). Plano: tabela `departamentos` mantida por SQL, seleção no primeiro acesso e item **"Meu setor"** no menu para trocar depois. Puxar do Microsoft 365: só se vier no próprio login (claim do Entra, sem Graph) e o campo estiver preenchido para todos — avaliar com o App Registration. | Lista do RH |
| P-042 | ⚪ | regra | **Ordem dos assuntos** (pergunta do Renato): hoje a ordem foi definida pela TI, sem contagem. Para ordenar por volume, falta a **quantidade de chamados por tipo** no sistema antigo (exportação única do Lists, sem integração); depois é só mudar a ordem na tela de Configurações → Assuntos (ADR 0022). | Números do sistema antigo |
| P-021 | ⚪ | regra | Alerta de chamado `transferido` parado (ideia do dono, sem pressa). | Fase 2 |
| P-022 | 🟡 | ambiente | **`dev` criado no plano Free em 2026-10-15** (`central-chamados-dev`, sa-east-1, migrations e seed aplicados). Falta: assinatura da diretoria para o **Pro** e o projeto `prod`. | Assinatura da diretoria |
| P-027 | ⚪ | docs | Salvar o PDF do mockup em `docs/ui/central-chamados-ui-ux.pdf` (o `docs/ui-ux.md` aponta para ele). | Dono do projeto |
| P-030 | ⚪ | web | No modo simulado, a sessão fica num cookie: **um navegador = um usuário por vez**. Para ver Ana e Rafael ao mesmo tempo, abra a aba da Ana, depois entre como Rafael em outra aba — a da Ana continua como Ana até recarregar (é o que o E2E faz). Some com o login real. | Implementação real (1A-2) |
| P-031 | ⚪ | ci | `pnpm e2e` não roda no CI (baixar o navegador deixa o CI lento). Incluir quando a implementação real existir, junto com o banco local no CI. | 1A-4 restante |
| P-033 | ⚪ | ambiente | O `uv` foi instalado com `pip install --user` e ficou fora do PATH: usar `python -m uv` ou adicionar `%APPDATA%\Python\Python314\Scripts` ao PATH. | Quando quiser |
| P-036 | ⚪ | ci | Ações do CI (`checkout@v4`, `setup-uv@v6`, `supabase/setup-cli@v1`) usam Node 20, descontinuado no GitHub: atualizar as versões quando saírem. | Quando quiser |
| P-038 | ⚪ | api | Sem limite de requisições por usuário (rate limit) na API: na Vercel não há onde guardar a contagem sem serviço extra. Avaliar no go-live as regras de firewall da Vercel (WAF) para a API. | Go-live |

## Resolvidas

| Código | Data | Como foi resolvido |
|---|---|---|
| P-050 | 2026-12-22 | **CI "Banco" vermelho desde 2026-11-09** (etapa 2A): (1) o pgTAP 022 chamava `lives_ok`/`throws_ok` como `central_api` sem `usage` no schema `extensions` (onde fica o pgTAP) — o teste ganha o mesmo `grant` do 011; (2) salvar opções de "Qual sistema?" pelo Painel dava `permission denied for function cores_validas` (a constraint `campos_form_cores_validas` chama a função, que nunca teve GRANT) — migration 0038 dá `execute` ao `central_api`, com pgTAP 023. Validado com Supabase local: 212 testes pgTAP, 21 de integração da API e a camada real. **No dev da nuvem, rodar o `db push`** para o Painel salvar sistemas. (P-048 e P-049 estão no PR da entrega 1 do relatório do Renato.) |
| P-002 | 2026-10-18 | Decisão do dono: sem Docker local; o banco local roda só no CI (job `banco`). |
| P-032 | 2026-10-18 | API no ar na Vercel com Services (`vercel.json` na raiz, `/api/saude` ok) — ADR 0017. |
| P-035 | 2026-10-18 | Provedor de e-mail desligado no Supabase da nuvem; login só com conta Microsoft (2026-10-15). |
| P-040 | 2026-10-08 | **Dashboard** feito na Fase 1 a pedido do dono: botão no topo da área da TI, quatro blocos (resumo, volume, equipe, prazo e espera), horas úteis, padrão 30 dias, calculado no navegador ([ADR 0013](adr/0013-dashboard-calculado-no-navegador.md)). |
| P-039 | 2026-10-07 | Resolvida com as unificações do dono: "Sistemas da empresa" + "Acesso, senha e bloqueio" → **Solicitações de acesso e Permissões** ("Qual sistema?": Sienge, CVCRM, Construpoint, Construmanager, Docusign, Prevision, Metadados, Não se aplica — cada um com sua cor); "Internet, rede ou VPN" + "Infraestrutura" → **Internet / Infraestrutura**; "Redefinição de senha" em Microsoft. |
| P-015 | 2026-10-07 | O `supabase start` do job `banco` do CI roda com o provider Azure ligado usando valores falsos em `AZURE_*` (ver `.github/workflows/ci.yml`). Local, basta exportar as mesmas variáveis. |
| P-029 | 2026-10-07 | Decisão do dono: arrastar com o dedo. `@dnd-kit/core` com mouse, toque (segurar ~0,25 s) e teclado, rolagem automática na borda (ADR 0010). Testes: teclado (unitário) e mouse/toque (E2E). |
| P-026 | 2026-10-07 | Obsoleta: não existe mais previsão automática antes de enviar — o prazo é definido pela TI (ADR 0009). Rota `GET /categorias/{id}/previsao` removida. |
| P-010 | 2026-10-07 | Obsoleta: o prazo não depende mais da categoria (ADR 0009). Trocar a categoria não mexe no prazo. |
| P-037 | 2026-10-06 | Decisão do dono: não haverá "O que foi feito" ao concluir — o **Relato técnico** já cumpre esse papel. |
| P-005 | 2026-10-06 | Decisão do dono: integração Microsoft só para o login, e só `@dommainc.com.br` acessa. Migration 0018 (perfil fora do domínio nasce inativo) + login single-tenant e sessão limitada (`docs/go-live.md`, passo 5). Desligamento = bloquear no Microsoft; opcionalmente `ativo = false`. |
| P-009 | 2026-10-06 | Migration 0018: leituras do solicitante exigem perfil ativo (`app.eu_ativo()`, `app.eh_solicitante_do_chamado`). Teste `005`. |
| P-008 | 2026-10-06 | Decisão do dono: tela de Configurações (categorias, campos, SLA, feriados) fica para a **Fase 2**; até lá, SQL. Lembrete: cadastrar feriados de 2028 antes do fim de 2027. **Feito em 2026-11-06**: tela `/atendimento/painel` ([ADR 0022](adr/0022-configuracoes-pela-tela.md)); os feriados de 2028 já podem ser cadastrados por ela. |
| P-014 | 2026-10-06 | Procedimento em `docs/go-live.md`, passo 3: `seed.sql` é idempotente e roda uma vez por `psql` em cada projeto; `seed.dev.sql` nunca na nuvem. |
| P-034 | 2026-10-06 | Validado no job `banco` do CI (Supabase local no runner): abrir, assumir, transferir, aguardar, nota interna, resposta automática, lido, concluir, cancelar, permissões e anexo (upload assinado → mover → download) passaram contra o banco real. Falta só repetir no projeto `dev` da nuvem. |
| P-023 | 2026-10-06 | Job `banco` do CI aplica as 17 migrations do zero e roda os 62 testes pgTAP a cada push. Ajustes nos testes: ids próprios no 001 (colidiam com o `seed.dev.sql`), `grant central_api` só na transação de teste (Postgres 17 não deixa o criador assumir o papel) e acesso ao pgTAP no 004. |
| P-028 | 2026-10-06 | Rotas criadas na API (`app/routers/chamados.py`, ADR 0008) com o contrato de `apps/web/lib/dados/tipos.ts`; testadas em memória. Validação com banco segue em P-034. |
| P-016 | 2026-10-06 | `supabase/seed.dev.sql` criado (4 usuários de teste, senha local do `central_api`) e incluído no `config.toml`. Não executado ainda (P-023). |
| P-013 | 2026-10-06 | Documentado em `docs/banco.md`: usuário com chamados não é apagado; desligamento = `ativo = false` (quem marca continua em P-005). |
| P-006 | 2026-10-05 | Técnico **pode** abrir chamado: a TI também vê o formulário de abertura (ajustar a nova 1A-3). |
| P-007 | 2026-10-05 | Resolver **não** grava mensagem automática no chat; o encerramento segue só pela mudança de status. |
| P-025 | 2026-10-05 | Mockup do dono (9 telas) virou `docs/ui-ux.md` + base visual no front. Adaptado ao ADR 0005; contato = telefone/celular. |
| P-024 | 2026-10-05 | ADR 0006: front usa `lib/dados/` com versão simulada (navegador) até existir banco; versão real depois da 1A-2. |
| P-019 | 2026-10-05 | Migration `20261005120000_status_simplificados.sql` + testes `002_status.test.sql`. Escrita, não executada (P-023). |
| P-011 | 2026-10-05 | `alter default privileges revoke execute on functions from public` na mesma migration (global: o Postgres não permite revogar por schema). Teste na `002`. |
| P-001 | 2026-10-05 | `git init` (branch `main`) + commit inicial; `.gitattributes` fixa quebra de linha LF. |
| P-020 | 2026-10-05 | Nova 1A-3 salva já com os 6 status; 1B/1C/1D receberam aviso de desatualizados. `escopo.md` continua como documento de origem (CLAUDE.md e ADRs prevalecem). |
| P-018 | 2026-10-05 | Status simplificados para 6 (`docs/adr/0005`). Concluído é final; técnico conclui mesmo sem resposta do solicitante; sem fechamento automático. |
| P-003 | 2026-10-05 | Qualquer técnico pode devolver um `transferido` à fila (ADR 0005). Alerta de parado virou P-021. |
| P-004 | 2026-10-05 | Devolver à fila limpa o responsável (ADR 0005). |
| P-012 | 2026-10-05 | Coberto pela migration de P-019 (checks dos novos status). |
| P-017 | 2026-10-05 | Aprovado: o `ci.yml` básico (1A-4) entra antes da 1A-3 Entrega 2. |
