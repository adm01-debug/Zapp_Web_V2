# X191 — Checklist, suporte, especialista, vídeos

- **Estado**: PARCIAL
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.16 Talk X — Fase 15 · Ajuda (X189–X191: 1 concluído)

## Descrição e origem

Checklist, suporte, especialista, vídeos.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.16 Talk X — Fase 15 · Ajuda (X189–X191: 1 concluído)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): BLOQUEADO.
- **Planejado**: Botões e vídeos
- **Existe hoje** (evidência da auditoria): Nada em TalkXHelpCenter.tsx; support_contact/talkx_help_views = 0
- **Falta**: (1) aplicar a migration `20261231150000_x191_contatos_da_ajuda_talkx.sql`, que cria
  as linhas dos contatos; (2) o dono informar número ou pessoa e horário (N40), pela própria tela;
  (3) gravar os vídeos. Sem vídeo gravado não há seção de vídeos.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Sem canal de ajuda humana

## Dependências

N40 + gravação dos vídeos

## Critério de aceite

- Botões e vídeos
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Entrega (13/12/2026) ? leitura de artigo e ranking da grade

- Banco (já na `main` desde a X191 de banco, migration
  `20261010071304_talkx_help_views_top_topics.sql`): tabela `talkx_help_views`
  (insert próprio, leitura só do dono) e RPC `talkx_help_top_topics(p_days)`
  (`SECURITY DEFINER`, devolve apenas `article_id`, `views` e `unique_viewers`).
- `help/talkxTopTopics.ts` (novo): fonte única do ranking ? `fetchTalkXTopTopics`,
  `rankHelpTopicsByViews`, com as constantes da etapa
  (`TALKX_TOP_TOPICS_DAYS = 90`, `TALKX_TOP_TOPICS_MIN_VIEWS = 30`).
- `help/TalkXHelpCenter.tsx`: todo artigo aberto grava uma linha em
  `talkx_help_views` (vale também para link direto e anterior/próximo), e a grade
  de tópicos vira **"Tópicos mais buscados"** ordenada por leitura quando passa
  de 30 leituras em 90 dias; abaixo disso o título segue "Tópicos" e a ordem do
  índice não muda. `article_id` fora do índice não conta para o piso.
- `help/recordTalkXHelpView.ts`: falha de gravação (RLS, rede) não vira rejeição
  solta no meio da leitura, só aviso no console.
- Testes: `help/__tests__/talkxTopTopics.test.ts` (piso, ordem, id removido) e 4
  casos novos em `help/__tests__/TalkXHelpCenter.test.tsx` (grava visualização ao
  abrir; "Tópicos" com 29 leituras; "mais buscados" com 30+; RPC fora do ar não
  quebra a tela).
- `TalkXHelp.tsx` mostra a lista **"Mais vistos"** (até 5 artigos com contagem) no
  topo da Ajuda desde 31/12/2026. Essa ligação era da PR #3897, da qual a #3934
  dependia, e que nunca entrou na `main`.

## Entrega (31/12/2026) — checklist, guia rápido e contatos

- `help/TalkXHelpActions.tsx`: coluna de ações da página inicial da Ajuda.
  - **Checklist antes de enviar**: confere o rascunho mais recente de quem está na tela pela RPC
    `talkx_campaign_launch_checks`, a mesma do lançamento. "Corrigir" abre o assistente no passo que
    falta. Sem rascunho, ou com o servidor fora do ar, a lista é só orientação e nada fica verde.
  - **Abrir guia rápido**: `docs/talkx/help/guias/guia-rapido.md`.
  - **Falar com suporte / especialista**: WhatsApp, e-mail ou chat interno, com o horário. Sem
    cadastro, o botão fica desabilitado com o motivo, e o gestor vê o atalho para Configurações.
- `tracking/TalkXHelpContactsCard.tsx`: formulário dos dois contatos nas Configurações do Talk X.
- Não foi criada a RPC `talkx_campaign_preflight` do plano: os 5 itens já existem na RPC de lançamento.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: BLOQUEADO
<!-- origem 3844 --> - **Falta**: Tudo
