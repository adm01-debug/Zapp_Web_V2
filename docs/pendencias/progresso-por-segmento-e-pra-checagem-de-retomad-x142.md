# X142 — Progresso por segmento e pré-checagem de retomada

- **Estado**: ✅ ENTREGUE (verificado 06/12/2026)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)

## Descrição e origem

Progresso por segmento e pré-checagem de retomada.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)).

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

## Prova de hoje (06/12/2026)

O item já estava implementado na `main`; a auditoria de 12/10 estava desatualizada. Evidência byte-a-byte:

- **RPC 1 — progresso por segmento**: `supabase/migrations/20261012115900_talkx_campaign_segment_progress.sql` cria `public.talkx_campaign_segment_progress`; leitor em `src/hooks/integrations/useTalkXSegmentProgress.ts:27` (`supabase.rpc('talkx_campaign_segment_progress', ...)`); a tabela é renderizada via `src/components/talkx/tracking/TalkXSegmentProgressTable.tsx` e consumida em `src/components/talkx/report/TalkXCampaignReport.tsx:143`.
- **RPC 2 — pré-checagem de retomada**: `supabase/migrations/20261108211000_talkx_campaign_resume_precheck.sql` cria `public.talkx_campaign_resume_precheck`; leitor em `src/hooks/integrations/useTalkXServerResumePrecheck.ts:65`; ligado na UI em `src/components/talkx/TalkXLiveMonitor.tsx:153`.
- **Checklist persistido (X026)**: `public.log_talkx_campaign_checklist(uuid, jsonb)` em `supabase/migrations/20261003202707_talkx_counters_checklist_duplicate.sql:410`, gravando o evento `checklist` com ator.
- **Teste**: `src/hooks/integrations/__tests__/useTalkXSegmentProgress.test.ts` cobre o hook.
