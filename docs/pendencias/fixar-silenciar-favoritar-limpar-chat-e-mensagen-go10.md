# GO-10 — Fixar, silenciar, favoritar, limpar chat e mensagens temporárias

- **Estado**: ENTREGUE (13/12/2026) ? pin/unpin/mute/unmute de ponta a ponta; star/clear/disappearing inexistentes nos dois provedores
- **Prioridade**: P3
- **Anexo**: 05 · **Seção**: 3.8 Evolution GO — recursos da v2 sem equivalente na GO e botões que quebram

## Descrição e origem

Fixar, silenciar, favoritar, limpar chat e mensagens temporárias.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.8 Evolution GO — recursos da v2 sem equivalente na GO e botões que quebram).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: O hook manda pin-chat, unpin-chat, mute-chat, star-message, clear-chat, set-disappearing (src/hooks/evolution/useEvolutionMessaging.ts:90-143), que não existem no roteador; travado por it.fails em src/hooks/evolution/__tests__/useEvolutionMessaging.test.ts:390. A GO tem /chat/pin e /chat/mute
- **Existe hoje** (evidência da auditoria): Não (sem consumidor)
- **Falta**: —
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Oportunidade: a GO suporta fixar/silenciar

## Dependências

Nenhuma registrada.

## Critério de aceite

- O hook manda pin-chat, unpin-chat, mute-chat, star-message, clear-chat, set-disappearing (src/hooks/evolution/useEvolutionMessaging.ts:90-143), que não existem no roteador; travado por it.fails em src/hooks/evolution/__tests__/useEvolutionMessaging.test.ts:390. A GO tem /chat/pin e /chat/mute
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

**Entregue nesta rodada (com prova):**

- `_shared/evolution-go-routes.ts`: `/chat/pinChat|pin`, `/chat/unpinChat|unpin`, `/chat/muteChat|mute`,
  `/chat/unmuteChat|unmute` viram `/chat/pin|unpin|mute|unmute` (GO). Sem `chat`/`number` -> `invalid`
  (fail-closed, nao manda corpo vazio ao provedor). `mute` repassa `duration`.
- `evolution-api/index.ts`: actions `pin-chat`, `unpin-chat`, `mute-chat`, `unmute-chat`; na v2 respondem
  `notSupported` (nao mais "acao desconhecida").
- `useEvolutionMessaging.ts`: `pinChat`, `unpinChat`, `muteChat(chat, duration?)`, `unmuteChat` exportados.
- UI: `src/components/inbox/chat/ChatWhatsAppChatMenu.tsx` montado no menu do cabecalho da conversa
  (`ChatPanelHeader`), submenu "No WhatsApp" com Fixar / Desafixar / Silenciar por 8 horas / Reativar.

**Provas medidas:**

- `deno test _shared/__tests__/evolution-go-routes.test.ts` -> 41 passed, 0 failed (4 casos novos).
- `deno check evolution-api/index.ts` -> exit 0.
- `vitest src/hooks/evolution/__tests__/useEvolutionMessaging.test.ts` -> 47 passed (4 casos novos; o
  contrato `todas as acoes do hook existem no roteador` passou a exigir `pin-chat` presente).
- `vitest src/components/inbox/chat/__tests__/` -> 453 passed (68 arquivos; inclui o menu novo, 5/5).
- `tsc --noEmit` sem erro nos arquivos tocados.

**O que nao foi implementado, e por que:**

- `star-message`, `clear-chat` e `set-disappearing`: nem a Evolution v2 nem a GO expoem endpoint
  (`GO_GAPS` lista como exclusivos GO apenas /chat/mute,unmute,pin,unpin). Nao ha backend para ligar;
  reimplementar no front repetiria o bug das seis acoes sem tratador.
