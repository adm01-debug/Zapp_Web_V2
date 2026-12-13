# A7A — Índice keyset, página por cursor, leitura em lote, view de leitura, busca com trecho

- **Estado**: PARCIAL — código entregue na PR #3923; falta aplicar a migration em produção
- **Prioridade**: P3
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação

## Descrição e origem

Índice keyset, página por cursor, leitura em lote, view de leitura, busca com trecho.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Índice (cid,created_at,id), view team_message_read_state, snippet
- **Existe hoje** (evidência da auditoria): RPCs existem (e38–e40) mas: índice ausente (grep vazio), sem desempate por id e sem piso em p_limit (20260930280000:77-78), view inexistente, busca sem snippet
- **Falta**: Completar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Implementação — 13/12/2026

- **Gap da auditoria (12/10)**: "índice ausente (grep vazio), sem desempate por id e sem piso em p_limit, view inexistente, busca sem snippet".
- **O que já existia na main**: a view `public.team_message_read_state` (`supabase/migrations/20261009214931_team_message_read_state_view.sql:4`, `security_invoker`, `GRANT SELECT` para `authenticated`) e o cursor com desempate por `id` mais piso de `p_limit` (`get_team_messages_page`, `20261010064729_team_messages_page_cursor_tiebreak_and_min_limit.sql`).
- **O que faltava de verdade**: o índice era `(conversation_id, created_at DESC)` — sem a terceira coluna, o desempate `m.id < v_before_id` do cursor não é coberto; e `search_team_messages` devolvia o conteúdo inteiro, sem trecho.
- **Entregue (PR #3923)**: `supabase/migrations/20261213120000_a7b_team_messages_keyset_snippet.sql` cria `idx_team_messages_conv_created_id (conversation_id, created_at DESC, id DESC)` e remove o índice antigo (é prefixo do novo), e recria `search_team_messages` com a coluna `snippet` (recorte de 160 caracteres em volta do termo, `…` nas bordas, mensagem curta volta inteira).
- **Tela**: a busca do painel vem só do hook `src/hooks/team-chat/useTeamMessageSearch.ts:47` (`content: row.snippet ?? row.content`), que cai no `content` quando a base ainda não tem a migration.
- **Reconciliação com a C-04 (#3933)**: a branch A7B trazia um `useEffect` próprio no painel; a `main` consolidou a busca no hook. Na resolução do conflito ficou a versão da `main` (hook único) e o ganho da A7B (`snippet`) passou a viver dentro do hook.
- **Provas**: 17 testes passando em `useTeamChatPanel.search*.test.tsx` (2 casos novos), `tsc --noEmit -p tsconfig.app.json` sem erro, e a query do `RETURN QUERY` executada em leitura contra `team_messages` real (2 linhas, `snippet` correto).
- **Falta**: aplicar a migration em produção — mudança de banco, aguarda autorização do dono.

## Camadas afetadas

banco, functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Lentidão/pulos de mensagem quando adotar RPC

## Dependências

Nenhuma registrada.

## Critério de aceite

- Índice (cid,created_at,id), view team_message_read_state, snippet
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).