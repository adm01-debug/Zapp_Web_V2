# TC-66 — Presença real

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3515
  - O Team Chat (cabeçalho da conversa direta e bolinha dos membros do grupo) passa a ler a presença real de `agent_presence` via `useAgentPresenceMap()`, pela chave auth user id (`user_id` agora vem em `MemberProfile`): Online / Ausente / Offline. Antes `is_active` marcava todo colega como "Online".
  - Testes: `src/components/team-chat/__tests__/TeamMemberProfileHeader.presenca.test.tsx` (sem presença → Offline; online; away; chave errada; grupo).
  - Fora: o hook órfão `src/hooks/team-chat/useTeamPresence.ts` (canal realtime por conversa, sem uso) não foi removido — a presença da casa vem de `agent_presence`/`useAgentPresenceMap`.
  - Lista de conversas (13/12/2026): a bolinha de presença também aparece na lista, em conversa direta, lendo `agent_presence` pelo auth user id do outro participante (`TeamConversationList.tsx`) — `profile.user_id` passou a vir no select de `useTeamConversations`. Testes: `src/components/team-chat/__tests__/TeamConversationList.presenca.test.tsx` (online, offline, `currentUserId` como profile id, grupo, membro sem `user_id`).
- **Prioridade**: P2
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação

## Descrição e origem

Presença real.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: useAgentPresenceMap
- **Existe hoje** (evidência da auditoria): "Online/Offline" vem de is_active (conta ativa) — TeamMemberProfileHeader.tsx:74,81-82, TeamMemberDetails.tsx:77; useTeamPresence.ts órfão
- **Falta**: Usar presença real
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Mostra "Online" para quem está desligado

## Dependências

Nenhuma registrada.

## Critério de aceite

- useAgentPresenceMap
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3515) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3515
