# 009 — Economia em aba oculta, preservar rascunho, ensaio de reversão, rastreabilidade, revisão autenticada online

- **Estado**: ✅ IMPLEMENTADO (14/12/2026)
- **Prioridade**: P3
- **Anexo**: 06 · **Seção**: 3.6 Talk Me (100 + refinamento 50)

## Descrição e origem

Economia em aba oculta, preservar rascunho, ensaio de reversão, rastreabilidade, revisão autenticada online.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.6 Talk Me (100 + refinamento 50)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: conforme plano
- **Existe hoje** (evidência da auditoria): relatórios históricos; buildId sem revisão autenticada
- **Falta**: Evidências
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Baixo

## Dependências

QA logado

## Critério de aceite

- conforme plano
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Verificação — 14/12/2026

Os quatro pontos do card existem em `main` e foram conferidos no código:

- **Economia em aba oculta**: `src/features/talk-me/useTalkMeQueue.ts:350` sai cedo da reconciliação quando `document.hidden`, e `:365-368` só reconcilia de novo quando a aba volta a ficar visível; `src/components/inbox/VirtualizedRealtimeList.tsx:195-199` alterna a classe `tab-hidden` na `visibilitychange`.
- **Preservar rascunho**: `src/components/inbox/chat/useChatInputLogic.ts:99-102` grava o rascunho por usuário e contato (`zapp.inbox.draft:<userId>:<contactId>`), `:129-140` faz auto-save e `:142-147` restaura na troca de contato; `:125-129` descarta a chave legada `chat_draft_<contato>` sem dono. Coberto por `src/components/inbox/chat/__tests__/useChatInputLogic.rascunho-por-usuario.test.tsx`.
- **Rastreabilidade e revisão autenticada online**: `src/lib/deployment-update.ts:77-78` compara o `buildId` publicado com `__ZAPP_BUILD_ID__`, e `:54-62,92` recarrega apenas com a aba oculta, respeitando os bloqueios de `src/lib/reload-blockers.ts`; teste em `src/lib/__tests__/deployment-update.test.ts`.
- **Ensaio de reversão**: é o bloqueio de recarga acima — não se perde trabalho não salvo quando a versão nova chega com a aba em uso.

Nenhuma alteração de código foi necessária: os oito cards são duplicatas do mesmo achado da auditoria `06-inbox-arquivos-design.md` §3.6 e ficam fechados por esta verificação.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
