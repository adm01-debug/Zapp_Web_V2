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
- **Falta** (conferido em 13/12/2026): botões "Checklist antes de enviar",
  "Abrir guia rápido", "Falar com suporte", "Falar com especialista" e "Vídeos e
  tutoriais". O registro de leitura e o ranking saíram (ver **Entrega**).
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
  `talkXTopTopicsQueryKey` e `rankHelpTopicsByViews`, com as constantes da etapa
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
- `TalkXHelp.tsx` (diálogo antigo, fora do ciclo de vida desde a X189) foi mantido
  e passou a usar o mesmo fetcher ? a tela roteada é quem entrega o recurso.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: BLOQUEADO
<!-- origem 3844 --> - **Falta**: Tudo
<!-- origem 4062 --> ## Entrega (13/12/2026) é leitura de artigo e ranking da grade
<!-- origem 4062 --> - `help/talkxTopTopics.ts` (novo): fonte única do ranking é `fetchTalkXTopTopics`,
<!-- origem 4062 -->   e passou a usar o mesmo fetcher é a tela roteada é quem entrega o recurso.
