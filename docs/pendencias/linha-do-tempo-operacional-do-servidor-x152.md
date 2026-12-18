# X152 — Linha do tempo operacional do servidor

- **Estado**: ✅ IMPLEMENTADO (14/12/2026)
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)

## Descrição e origem

Linha do tempo operacional do servidor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Tipos, ícones, "Ver todos"
- **Existe hoje** (evidência da auditoria): useTalkXEvents.ts:46 (limit 50)
- **Falta**: RPC
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

X141

## Critério de aceite

- Tipos, ícones, "Ver todos"
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Verifica??o ? 14/12/2026

Crit?rio de aceite cumprido e conferido no c?digo de `origin/main`:

- **Tipos e ?cones**: `src/components/talkx/tracking/TalkXOperationalTimeline.tsx:14-26` ? cada item sai do mapa `talkxTimelineCopy` (?cone, cor, t?tulo e frase em portugu?s), eliminando o tipo cru do banco ("resumed").
- **"Ver todos"**: card mostra os 5 ?ltimos e o bot?o abre painel lateral com filtro por tipo e p?gina seguinte por cursor.
- **Leitura no servidor**: `src/hooks/integrations/useTalkXCampaignTimeline.ts:86-96` pagina com `.limit(pageSize)` e cursor composto (`created_at.lt` / `and(created_at.eq.,id.lt)`), substituindo o `limit 50` fixo de `useTalkXEvents`.
- **Montado nas telas**: `TalkXLiveMonitor.tsx`, `TalkXCampaignPaused.tsx`, `TalkXPausedTabsPanel.tsx`, `TalkXCampaignReport.tsx`; testes `TalkXOperationalTimeline.test.tsx` e `talkxTimelineCopy.test.ts` citam X152.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: PARCIAL
