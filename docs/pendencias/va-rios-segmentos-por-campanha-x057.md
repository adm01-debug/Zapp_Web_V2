# X057 — Vários segmentos por campanha

- **Estado**: ENTREGUE — ? IMPLEMENTADO
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)

## Descrição e origem

Vários segmentos por campanha.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)).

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

## Entregue (05/12/2026) ? conferido contra o codigo e provado

A auditoria de 12/10 apontava "so estrutura". A conferencia byte a byte mostra que a lacuna foi fechada
depois dela:

- `save_talkx_campaign_draft` le `payload.segment_ids` (1..10, `active`, sem repeticao), grava a lista
  ORDENADA em `talkx_campaign_segments` (helper `talkx_sync_campaign_segments`) e mantem
  `segment_id = primeiro` para leitores antigos ? `20261009032420_x057b_rpc_segmentos.sql`.
- `snapshot_talkx_campaign_audience` avalia o motor uma vez POR segmento e deduplica: cada contato entra
  uma unica vez, no PRIMEIRO segmento (menor position) que o contem; `talkx_recipients.segment_id`
  registra de qual segmento ele veio.
- UI: `src/components/talkx/useCampaignEditor.ts:474` guarda a lista (`campaign.segment_ids`), o passo 1
  soma a uniao via RPC (`countAudience(null, segmentIds)`) e o salvamento envia `segment_ids` +
  `segment_id` espelhado (linhas 1035-1038).

Provas: `scripts/db-audit/talkx-campaign-segments.test.sh` (X057a estrutural) e
`scripts/db-audit/talkx-campaign-segments-rpc.test.sh` (X057b: ordem, teto de 10, dedupe com 19
destinatarios e primeiro segmento por contato) ? ambos 7/7 verdes.

## Correção de 02/12/2026 — a volta não estava ligada

A entrega de 05/12 acima cobre a **ida** (salvar vários segmentos). Faltava a **volta**: `public.talkx_campaigns`
não tem coluna `segment_ids`, então reabrir uma campanha de 3 segmentos mostrava 1 — salvar de novo apagava
os outros 2 (`useCampaignEditor.ts:471` caía no `segment_id` singular). Fechado junto com este item: a query
de campanhas (`src/hooks/integrations/useTalkX.ts:284`) passou a pedir o embed
`talkx_campaign_segments(segment_id, position)` e `comSegmentIdsDoEmbed` (`useTalkX.ts:128`) deriva a lista
na ordem de `position`; `useCampaignEditor.ts:474` lê `campaign.segment_ids ?? ...`. Prova:
`src/hooks/integrations/__tests__/useTalkX.segmentosDaCampanha.test.tsx`.

## Conferencia de 13/12/2026
Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ? IMPLEMENTADO
<!-- origem 4062 --> - **Estado**: é IMPLEMENTADO
<!-- origem 4062 --> ## Entregue (05/12/2026) é conferido contra o codigo e provado
<!-- origem 4062 -->   `segment_id = primeiro` para leitores antigos é `20261009032420_x057b_rpc_segmentos.sql`.
<!-- origem 4062 --> destinatarios e primeiro segmento por contato) é ambos 7/7 verdes.
<!-- origem 4062 --> na ordem de `position`; `useCampaignEditor.ts:474` lê `campaign.segment_ids éé ...`. Prova:
