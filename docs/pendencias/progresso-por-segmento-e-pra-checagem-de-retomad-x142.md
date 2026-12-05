# X142 — Progresso por segmento e pré-checagem de retomada

- **Estado**: CONCLUÍDO (06/12/2026)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)

## Descrição e origem

Progresso por segmento e pré-checagem de retomada.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)).

## Entrega (06/12/2026)

- RPC `talkx_campaign_segment_progress` consumida por
  `useTalkXSegmentProgress.ts:27` e exibida em `report/TalkXCampaignReport.tsx:378`
  (`TalkXSegmentProgressTable`).
- Pré-checagem de retomada: `useTalkXServerResumePrecheck.ts` (RPC no servidor, sem
  checar só no cliente) + `tracking/TalkXServerResumePrecheck.tsx`, montados em
  `TalkXLiveMonitor.tsx:153`; o checklist X026 continua valendo
  (`useTalkXResumeChecklist.ts:240` usa `talkx_engine_window_open`).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: 2 RPCs
- **Existe hoje** (evidência da auditoria): Checklist X026 no banco
- **Falta**: RPCs
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

X057

## Critério de aceite

- 2 RPCs
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).