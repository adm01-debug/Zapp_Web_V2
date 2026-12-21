# C-04 — Team Chat: RPCs E37–E49 sem consumidor

- **Estado**: ENTREGUE em 13/12/2026
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 5. Achados fora dos planos (varredura de código)

## Descrição e origem

Team Chat: RPCs E37–E49 sem consumidor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (5. Achados fora dos planos (varredura de código)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: (plano Team Chat — área 03)
- **Existe hoje** (evidência da auditoria): get_team_inbox, get_team_messages_page, search_team_messages, toggle_team_reaction, mark_team_conversation_read, leave_team_group, remove_team_member, set_team_member_pref, set_team_member_role, transfer_team_conversation_department — 0 referências em src/functions; busca é feita só sobre mensagens carregadas (TeamChatPanel.tsx:106-115)
- **Falta**: migrar o front ou dropar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Implementação — 13/12/2026

- **Gap da auditoria (12/10)**: 10 RPCs de Team Chat com "0 referências em src/"; a busca era feita só nas mensagens já carregadas (`TeamChatPanel.tsx:106-115`), então mensagem antiga nunca era achada.
- **Hoje, os 10 têm consumidor de front**: `get_team_inbox` e `get_team_messages_page` em `src/hooks/team-chat/useTeamMessages.ts:72` e `teamChatTypes.ts:18-20`; `search_team_messages` em `src/components/team-chat/useTeamChatPanel.ts:323`; `toggle_team_reaction`, `mark_team_conversation_read`, `leave_team_group`, `remove_team_member`, `set_team_member_pref`, `set_team_member_role` e `transfer_team_conversation_department` — 1 chamada cada em `src/` fora de `types.ts` (contagem de 13/12/2026).
- **Testes que provam**: `src/components/team-chat/__tests__/useTeamChatPanel.search.test.tsx`, `useTeamChatPanel.search-antigas.test.tsx:144` e `team-chat-exhaustive-audit.test.ts:262-263`.
- **Dívida registrada, não apagada**: `src/hooks/team-chat/useTeamMessageSearch.ts` é um hook de busca pronto que nenhum componente consome (o painel chama a RPC inline). Não foi removido — é trabalho parcial de outro agente. A unificação (painel passando a usar o hook) fica como item de refactor, não como gap funcional.
As 10 RPCs da varredura passaram a ter consumidor no front (uma por arquivo, conferido
com `grep -rn "'<rpc>'" src supabase/functions`):

| RPC | Consumidor |
| --- | --- |
| `get_team_inbox` | `src/hooks/team-chat/useTeamUnreadTotal.ts:74` |
| `get_team_messages_page` | `src/hooks/team-chat/useTeamMessages.ts:72` |
| `search_team_messages` | `src/hooks/team-chat/useTeamMessageSearch.ts:91` (e o painel consome o hook em `useTeamChatPanel.ts:302`) |
| `toggle_team_reaction` | `src/hooks/team-chat/useTeamMessageReactions.ts:116` |
| `mark_team_conversation_read` | `src/hooks/team-chat/useTeamMessages.ts:176` |
| `leave_team_group` | `src/hooks/team-chat/useTeamChatMutations.ts:301` |
| `remove_team_member` | `src/hooks/team-chat/useTeamChatMutations.ts:209` |
| `set_team_member_pref` | `src/hooks/team-chat/useTeamChatMutations.ts:152` |
| `set_team_member_role` | `src/hooks/team-chat/useTeamChatMutations.ts:254` |
| `transfer_team_conversation_department` | `src/hooks/team-chat/useTeamChatMutations.ts:404` |

- **Testes que provam**: `src/components/team-chat/__tests__/useTeamChatPanel.search.test.tsx`,
  `useTeamChatPanel.search-antigas.test.tsx:144` e `team-chat-exhaustive-audit.test.ts:262-263`.
O achado que sobrevivia era o inverso do registrado: `useTeamMessageSearch` (a busca
pronta no servidor) estava escrito e **sem consumidor**, enquanto `useTeamChatPanel`
mantinha uma copia inline da mesma consulta. As duas ficaram uma so -- o painel passou a
consumir o hook, que traz o recorte preso a termo+conversa, o erro separado de "nao
achou", o teto de 100 com "+" no contador e o `retry` do botao "Tentar novamente".

Verificado: `bunx vitest run src/components/team-chat src/hooks/team-chat` = 72 arquivos,
582 testes verdes; `bunx tsc -b --force` sem `error TS`; `lint-ratchet` novas=0.

### A7B entra pela fonte unica

O trecho em volta do termo (A7B, `snippet` da RPC) mapeado no hook em vez de no
painel: `row.snippet ?? row.content`. Base sem a migration aplicada devolve
`snippet` nulo e o conteudo inteiro continua valendo -- o mesmo fallback que a
PR #3923 fazia no bloco inline, agora num lugar so.

## Camadas afetadas

banco, RLS/permissões, functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Busca não acha mensagens antigas; superfície SQL exposta sem uso

## Dependências

Nenhuma registrada.

## Critério de aceite

- (plano Team Chat — área 03)
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
- **Estado**: ✅ ENTREGUE (13/12/2026 — verificado na main)
- **Falta**: nada — o front consome as RPCs
## Verificação (13/12/2026)
As dez RPCs do team chat deixaram de ser órfãs: `grep` em `src/` e `supabase/functions` (sem `types.ts`) devolve 5 a 31 referências por RPC. Exemplos concretos:
- `get_team_messages_page` → `src/hooks/team-chat/useTeamMessages.ts:72` (paginação por cursor, F38/SL-016);
- `search_team_messages` -> `src/hooks/team-chat/useTeamMessageSearch.ts:91` e `src/components/team-chat/useTeamChatPanel.ts:323`;
- `mark_team_conversation_read` -> `src/hooks/team-chat/useTeamMessages.ts:176`;
- `get_team_inbox`, `search_team_messages`, `toggle_team_reaction`, `mark_team_conversation_read`, `leave_team_group`, `remove_team_member`, `set_team_member_pref`, `set_team_member_role`, `transfer_team_conversation_department` → hooks/serviços de `src/hooks/team-chat/` e telas de Team Chat.
O `0 referências` do card descrevia 12/10/2026, antes da migração do front.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3969 --> - **Estado**: ENTREGUE (13/12/2026)
<!-- origem 3969 --> - **Falta**: nada -- as 10 RPCs tem consumidor na arvore hoje.
<!-- origem 3969 --> ## Entrega (13/12/2026)
<!-- origem 3969 --> As 10 RPCs da varredura passaram a ter consumidor no front (uma por arquivo, conferido
<!-- origem 3969 --> com `grep -rn "'<rpc>'" src supabase/functions`):
<!-- origem 3969 --> | RPC | Consumidor |
<!-- origem 3969 --> | --- | --- |
<!-- origem 3969 --> | `get_team_inbox` | `src/hooks/team-chat/useTeamUnreadTotal.ts:74` |
<!-- origem 3969 --> | `get_team_messages_page` | `src/hooks/team-chat/useTeamMessages.ts:72` |
<!-- origem 3969 --> | `search_team_messages` | `src/hooks/team-chat/useTeamMessageSearch.ts:91` (e o painel consome o hook em `useTeamChatPanel.ts:302`) |
<!-- origem 3969 --> | `toggle_team_reaction` | `src/hooks/team-chat/useTeamMessageReactions.ts:116` |
<!-- origem 3969 --> | `mark_team_conversation_read` | `src/hooks/team-chat/useTeamMessages.ts:176` |
<!-- origem 3969 --> | `leave_team_group` | `src/hooks/team-chat/useTeamChatMutations.ts:301` |
<!-- origem 3969 --> | `remove_team_member` | `src/hooks/team-chat/useTeamChatMutations.ts:209` |
<!-- origem 3969 --> | `set_team_member_pref` | `src/hooks/team-chat/useTeamChatMutations.ts:152` |
<!-- origem 3969 --> | `set_team_member_role` | `src/hooks/team-chat/useTeamChatMutations.ts:254` |
<!-- origem 3969 --> | `transfer_team_conversation_department` | `src/hooks/team-chat/useTeamChatMutations.ts:404` |
<!-- origem 3969 --> O achado que sobrevivia era o inverso do registrado: `useTeamMessageSearch` (a busca
<!-- origem 3969 --> pronta no servidor) estava escrito e **sem consumidor**, enquanto `useTeamChatPanel`
<!-- origem 3969 --> mantinha uma copia inline da mesma consulta. As duas ficaram uma so -- o painel passou a
<!-- origem 3969 --> consumir o hook, que traz o recorte preso a termo+conversa, o erro separado de "nao
<!-- origem 3969 --> achou", o teto de 100 com "+" no contador e o `retry` do botao "Tentar novamente".
<!-- origem 3969 --> Verificado: `bunx vitest run src/components/team-chat src/hooks/team-chat` = 72 arquivos,
<!-- origem 3969 --> 582 testes verdes; `bunx tsc -b --force` sem `error TS`; `lint-ratchet` novas=0.
<!-- origem 3969 --> ### A7B entra pela fonte unica
<!-- origem 3969 --> O trecho em volta do termo (A7B, `snippet` da RPC) mapeado no hook em vez de no
<!-- origem 3969 --> painel: `row.snippet ?? row.content`. Base sem a migration aplicada devolve
<!-- origem 3969 --> `snippet` nulo e o conteudo inteiro continua valendo -- o mesmo fallback que a
<!-- origem 3969 --> PR #3923 fazia no bloco inline, agora num lugar so.
<!-- origem 4034 --> - **Estado**: ENTREGUE em 13/12/2026
<!-- origem 4034 --> - **Falta**: migrar o front ou dropar
<!-- origem 4034 --> ## Implementação — 13/12/2026
<!-- origem 4034 --> - **Gap da auditoria (12/10)**: 10 RPCs de Team Chat com "0 referências em src/"; a busca era feita só nas mensagens já carregadas (`TeamChatPanel.tsx:106-115`), então mensagem antiga nunca era achada.
<!-- origem 4034 --> - **Hoje, os 10 têm consumidor de front**: `get_team_inbox` e `get_team_messages_page` em `src/hooks/team-chat/useTeamMessages.ts:72` e `teamChatTypes.ts:18-20`; `search_team_messages` em `src/components/team-chat/useTeamChatPanel.ts:323`; `toggle_team_reaction`, `mark_team_conversation_read`, `leave_team_group`, `remove_team_member`, `set_team_member_pref`, `set_team_member_role` e `transfer_team_conversation_department` — 1 chamada cada em `src/` fora de `types.ts` (contagem de 13/12/2026).
<!-- origem 4034 --> - **Testes que provam**: `src/components/team-chat/__tests__/useTeamChatPanel.search.test.tsx`, `useTeamChatPanel.search-antigas.test.tsx:144` e `team-chat-exhaustive-audit.test.ts:262-263`.
<!-- origem 4034 --> - **Dívida registrada, não apagada**: `src/hooks/team-chat/useTeamMessageSearch.ts` é um hook de busca pronto que nenhum componente consome (o painel chama a RPC inline). Não foi removido — é trabalho parcial de outro agente. A unificação (painel passando a usar o hook) fica como item de refactor, não como gap funcional.
<!-- origem 4062 --> painel: `row.snippet éé row.content`. Base sem a migration aplicada devolve
