-- =============================================================================
-- 0039 — Exemplo do campo "Assunto" por assunto (relatório do Renato, 21/12/2026).
--
-- O formulário mostrava sempre 'Ex.: "Impressora do 3º andar não imprime".', inclusive em Acessos e
-- Permissões, o que confundia. Cada assunto (categoria) passa a ter o próprio exemplo, editável pela TI no
-- Painel → Assuntos (ADR 0022). Vazio = sem exemplo. Os 4 assuntos de hoje já nascem preenchidos.
-- As permissões são as da tabela (leitura pelo RLS; a API grava como central_api).
-- =============================================================================

alter table public.categorias
  add column exemplo_assunto text
    constraint categorias_exemplo_assunto_tamanho check (length(exemplo_assunto) <= 100);

comment on column public.categorias.exemplo_assunto is
  'Exemplo mostrado abaixo do campo "Assunto" ao abrir chamado (sem o "Ex.:"). Vazio = sem exemplo.';

update public.categorias c
   set exemplo_assunto = e.exemplo
  from (values
    ('Solicitações de acesso e Permissões', 'Liberar acesso ao módulo Financeiro do Sienge'),
    ('Infraestrutura',                      'Impressora do 3º andar não imprime'),
    ('Microsoft',                           'Outlook não recebe e-mails'),
    ('Outros',                              'Instalar o AutoCAD no meu notebook')
  ) as e(nome, exemplo)
 where c.nome = e.nome
   and c.exemplo_assunto is null;
