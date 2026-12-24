# F86 — Menções com notificação

- **Estado**: IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação

## Descrição e origem

Menções com notificação.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Autocomplete de membros + notify_team_mentions
- **Existe hoje** (evidência da auditoria): TeamChatInputArea.tsx:10,136 usa o MentionAutocomplete do inbox; RPC de notificação inexistente
- **Falta**: RPC + lista de membros (reverificado 10/12/2026 — confirmado real: `notify_team_mentions` não existe em produção, o autocomplete só insere texto "@Nome" sem persistir o `profile_id` mencionado, e lista TODOS os perfis do time, não os membros da conversa. Item duplicado de TC-79. Decisão de arquitetura: convenção de captura/persistência do mencionado antes de qualquer RPC de notificação ter como saber quem notificar.)
## Verificação byte-a-byte (12/12/2026, antes de tocar no item)

- **Banco**: `notify_team_mentions` não existia em produção (`grep` 0 em `supabase/migrations`, e o
  `types.ts` gerado não a listava). `team_messages.metadata` já existia (jsonb) — guardar os ids não exigiu
  coluna nova. `notifications` não aceita INSERT direto do front: a policy só libera `type='goal'` com
  `dedupe_key` no padrão `goal:v1:...`, então notificação de menção precisa de `SECURITY DEFINER`.
- **Código**: `MentionAutocomplete` listava **todos** os perfis do time via `get_team_profiles` e o
  `handleSelect` só injetava `@Nome` como texto — nenhum `profile_id` chegava ao envio. `useSendTeamMessage`
  inseria sem `metadata`. `onSend` não recebia parâmetro.
- **Conclusão**: o gap descrito pela auditoria era real e era exatamente o impedimento para notificar.

## Entrega (12/12/2026)

- **Banco** (`supabase/migrations/20261212090000_tc79_notify_team_mentions.sql`):
  - `public.team_message_mentions` append-only (`message_id`, `mentioned_profile_id`, `created_at`),
    `unique(message_id, mentioned_profile_id)`, cascata com mensagem/conversa/perfil, índice
    `(mentioned_profile_id, created_at desc)`.
  - RLS: SELECT para membro da conversa, para o próprio mencionado e para admin/supervisor; INSERT/UPDATE/DELETE
    revogados (só a RPC escreve).
  - RPC `public.notify_team_mentions(p_message_id uuid)` **SECURITY DEFINER** com `search_path=public`:
    valida que quem chama é o autor da mensagem (`42501` se não), lê `metadata->'mentioned_profile_ids'`,
    ignora auto-menção e quem não é membro da conversa, grava em `team_message_mentions`
    (`on conflict do nothing`) e cria `notifications` (`type='mention'`) com
    `dedupe_key='mention:v1:<message>:<profile>'` (idempotente). `execute` só para `authenticated`.
- **Front**:
  - `useMentions` passou a guardar o `AgentMention` escolhido (id, não só o rótulo) e `mencionadosNoTexto`
    descarta quem apagou o `@Nome` antes de enviar.
  - `TeamChatInputArea` envia os ids em `onSend(mentionedProfileIds)` e usa `conversationId` no autocomplete.
  - `MentionAutocomplete` com `conversationId` sugere apenas membros da conversa
    (`team_conversation_members`), com fallback para `get_team_profiles` só quando a conversa não tem membros
    ou fora do Team Chat (inbox).
  - `useMentions`, `AgentMention`, `mentionLabel`, `mencionadosNoTexto` e `mentionHaystack` saíram para
    `src/components/inbox/chat/mentions.ts`: o `MentionAutocomplete.tsx` volta a exportar só o componente
    (paga 2 avisos `react-refresh/only-export-components` do baseline) e o hook fica testável sem montar UI.
  - `TeamChatInputArea` usa `clearDraft`/`hasDraftText`/`isDraftOverLimit` por destructuring (paga o aviso
    `react-hooks/exhaustive-deps` de `draft` no baseline).
  - `useSendTeamMessage` grava `metadata.mentioned_profile_ids` (deduplicado) e chama a RPC depois do insert;
    falha da RPC é logada e **não** derruba a mensagem já enviada.
- **Testes**: `MentionAutocomplete.tc79.test.tsx` (4) e `useSendTeamMessage.tc79.test.tsx` (3) — 7/7 verdes;
  regressão `src/hooks/team-chat`, `src/components/team-chat`, `src/components/inbox/chat` e
  `src/components/inbox/messaging` → 142 arquivos, 1057 testes verdes; `tsc -p tsconfig.app.json` exit 0.
- ~~Pendência de produção (regra 8)~~ — **fechada em 14/12/2026**: `notify_team_mentions` está em produção (ver conferência abaixo).
  autorizar, o front grava `metadata.mentioned_profile_ids` e a chamada da RPC falha silenciosamente (logada),
  sem quebrar o envio.

## Conferência em produção (14/12/2026)

- `public.notify_team_mentions(p_message_id uuid)` **existe** em produção
  (`pg_proc`, consultado em 14/12/2026). A pendência de produção registrada em 12/12
  está fechada; nenhuma migration precisa mais ser promovida.

## Camadas afetadas

banco, functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Mencionado não é avisado

## Dependências

F47

## Critério de aceite

- Autocomplete de membros + notify_team_mentions
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Reverificação 12/12/2026

- Implementação aberta: PR #3846 (`feat(team-chat): mencao avisa o mencionado (TC-79/F-86/F47)`) — autocomplete de membros + `notify_team_mentions`. Ainda não mergeada (fila).
- Continua **PARCIAL** até a #3846 entrar. Não reimplementar.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Pendência de produção (regra 8)**: a migration **não foi aplicada** em produção. Enquanto o dono não
<!-- origem 3977 --> - **Estado**: ENTREGUE — IMPLEMENTADO
<!-- origem 3977 --> ## Conferencia de 13/12/2026
<!-- origem 3977 --> Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
