# TC-81 — Realtime robusto

- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação

## Descrição e origem

Realtime robusto.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: removeChannel + log de CHANNEL_ERROR + refetch on reconnect
- **Existe hoje** (14/12/2026): IMPLEMENTADO. Os seis canais Realtime do Team Chat
  (`useTeamConversations`, `useTeamMessages`, `useTeamTyping`, `useTeamMessageReactions`,
  `useTeamReadState`, `useTeamPresence`) e o canal de notificação (`useTeamChatNotifications`)
  assinam com callback de status: `CHANNEL_ERROR`/`TIMED_OUT` vai para o logger
  (`team:inbox`, `team:messages`, `team:typing`, `team:reactions`, `team:read-state`,
  `team:presence`, `team:notifications`) e a leitura/consulta é revalidada na re-inscrição
  (`jaInscrito`, sem refetch no primeiro `SUBSCRIBED`). Os tópicos `postgres_changes` usam
  `uniqueRealtimeTopic` (uma instância por consumidor); presença mantém tópico estável, que é
  requisito do estado compartilhado de presence.
- **Evidência**: `src/hooks/team-chat/useTeamReadState.ts`, `useTeamPresence.ts`,
  `src/hooks/chat/useTeamChatNotifications.ts` e a suíte
  `src/hooks/team-chat/__tests__/useTeamChatRealtimeChannelErrors.test.tsx` (E91, 9 casos).
- **Falta**: nada neste item.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Conversa "congela" sem aviso

## Dependências

Nenhuma registrada.

## Critério de aceite

- removeChannel + log de CHANNEL_ERROR + refetch on reconnect
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).