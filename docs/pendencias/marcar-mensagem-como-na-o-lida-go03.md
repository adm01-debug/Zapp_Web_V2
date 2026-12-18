# GO-03 — Marcar mensagem como não lida

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 05 · **Seção**: 3.8 Evolution GO — recursos da v2 sem equivalente na GO e botões que quebram

## Descrição e origem

Marcar mensagem como não lida.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.8 Evolution GO — recursos da v2 sem equivalente na GO e botões que quebram).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: /chat/markMessageAsUnread → sem rota (evolution-api/index.ts:866)
- **Existe hoje** (evidência da auditoria): Sim. Dois menus: src/components/inbox/MessageContextActions.tsx:100-112, 170 e src/components/inbox/chat/MessageHoverToolbar.tsx:92-99, 170
- **Falta**: —
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

functions, integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

O atendente clica e recebe erro

## Dependências

Nenhuma registrada.

## Critério de aceite

- /chat/markMessageAsUnread → sem rota (evolution-api/index.ts:866)
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Evidência da entrega

A lacuna da auditoria (`/chat/markMessageAsUnread` sem rota em `evolution-api/index.ts:866`) **não existe mais**.

- **Rota na Edge** — `supabase/functions/evolution-api/index.ts:1552-1562`:
  `action === 'mark-unread'` → `POST /chat/markChatUnread/{instance}` com `{ chat: key.remoteJid, lastMessage: { key } }`.
  O endpoint v2 correto é `markChatUnread` (o `markMessageAsUnread` citado pela auditoria não existe na Evolution v2);
  só a `key` já validada pelo gate de visibilidade segue ao provedor.
- **GO** — `isGoFlavor` responde `200 { notSupported: true }` (`goActionNotSupported`, L.24), sem I/O no provedor e sem
  alimentar o circuit breaker.
- **Front trata o `notSupported`** — `src/components/inbox/chat/MessageHoverToolbar.tsx:130-135`: a marcação local no
  Zapp (`markUnreadInZapp`) acontece **antes**; `res?.notSupported` só registra log ("mantida só no Zapp") e exceção do
  provedor vira `log.warn`. O atendente recebe `toast.success('Marcada como não lida')` — nunca erro na tela.
- **Hook** — `src/hooks/evolution/useEvolutionMessaging.ts:71-72` (`markMessageAsUnread` → `callApi('mark-unread', …)`).
- **Menu de contexto** — `src/components/inbox/MessageContextActions.tsx:100-112,170`.
- **Testes** — `supabase/functions/evolution-api/index.test.ts:1254` (agente com contato visível chega ao provedor só com a
  key validada), `:1275` (agente sem contato visível → 403, sem I/O), `:1290` (GO → `notSupported` 200, sem I/O),
  `:1461` (gate de `mark-read`/`mark-unread` por `key`, não por `number`).
- **Rodado**: `deno test --allow-all evolution-api/index.test.ts` → **167 passed / 0 failed**;
  `npx vitest run src/hooks/evolution/__tests__/rotas-chamadas-existem.test.ts useEvolutionMessaging.test.ts` → **50 passed / 1 todo**.

## Conferencia de 13/12/2026
Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO
<!-- origem 4062 -->   Zapp (`markUnreadInZapp`) acontece **antes**; `resó.notSupported` só registra log ("mantida só no Zapp") e exceção do
