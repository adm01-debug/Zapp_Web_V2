# X057 — Vários segmentos por campanha

- **Estado**: ✅ ENTREGUE (02/12/2026)
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)

## Descrição e origem

Vários segmentos por campanha.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)).

## Entregue em 02/12/2026 — a volta que faltava

O item estava PARCIAL porque só a **ida** existia:

- `TalkXCampaignWizard.tsx` manda a lista escolhida; `useCampaignEditor.ts:1005`
  envia `segment_ids` no payload do rascunho;
- `save_talkx_campaign_draft` valida a lista (1 a 10, sem repetição, só segmento
  `status = 'active'`; linhas 104-119, 169-172, 189-207 do corpo ao vivo) e chama
  `talkx_sync_campaign_segments` (linhas 259 e 385), que grava a lista ordenada em
  `public.talkx_campaign_segments` (PK `(campaign_id, segment_id)`, UNIQUE
  `(campaign_id, position)`, CHECK `position` 1..10).

A **volta** não existia. `public.talkx_campaigns` **não tem coluna `segment_ids`**
(conferido no banco oficial `tnnnlkbymytvtqngbbqh`) e a query de campanhas pedia
`select('*')`. Com isso `campaign.segment_ids` chegava `undefined` e os dois
leitores caíam no `segment_id` espelhado, que é só o primeiro da lista:

- `useCampaignEditor.ts:471` (semente de `segmentIds`) → reabrir uma campanha de
  3 segmentos mostrava 1 **e salvar de novo apagava os outros 2**;
- `TalkXCampaignScheduled.tsx:794` → "1 segmento(s)" para qualquer campanha.

Correção: a query agora pede o embed
`talkx_campaign_segments(segment_id, position)` e `comSegmentIdsDoEmbed`
(`src/hooks/integrations/useTalkX.ts`) deriva `campaign.segment_ids` na ordem de
`position`. Lista vazia volta como `null` (não `[]`), para o fallback
`?? segment_id` da campanha legada continuar valendo.

Verificado: 7 testes novos em
`src/hooks/integrations/__tests__/useTalkX.segmentosDaCampanha.test.tsx` falham
todos contra o `useTalkX.ts` da `main` e passam com a correção;
`npx vitest run src/hooks/integrations src/components/talkx` = 262 arquivos /
2350 testes, 0 falhas; `tsc --noEmit -p tsconfig.app.json` e `eslint` limpos.

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: segment_ids[] no rascunho, dedupe no snapshot
- **Existe hoje** (evidência da auditoria): Só estrutura (20261002641230_talkx_v4_x057_segmentos.sql); useCampaignEditor.ts:339 guarda 1 segmentId; useTalkXSegments.ts:246 manda p_segment_ids: null
- **Falta**: RPC + snapshot + wizard
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Campanha só atinge 1 segmento

## Dependências

Nenhuma registrada.

## Critério de aceite

- segment_ids[] no rascunho, dedupe no snapshot
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).