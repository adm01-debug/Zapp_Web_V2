# X127 — Vários segmentos no wizard

- **Estado**: ENTREGUE — IMPLEMENTADO
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)

## Descrição e origem

Vários segmentos no wizard.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Seleção múltipla sem duplicar
- **Existe hoje** (evidência da auditoria): Seleção única
- **Falta**: Multi
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Implementado (conferido no codigo — o doc estava defasado)

- `useCampaignEditor.ts:470` — `segmentIds` e lista (com migracao do rascunho antigo de segmento unico: `segment_id` vira `[segment_id]`).
- `:473` — `toggleSegmentId`: adicionar/remover sem duplicar (`prev.includes`), a ordem escolhida e a ordem gravada.
- `:730` — `selectedSegments`; `:752` — contagem da UNIAO (`countAudience(null, segmentIds)`), nao a soma dos segmentos.
- `TalkXCampaignWizard.tsx:469,490` — chips de selecao multipla com `aria-pressed` e botao de remover por segmento.
- `supabase/migrations/20261009032420_x057b_rpc_segmentos.sql:594` — a RPC grava a lista inteira em `talkx_campaign_segments` (duplicata barrada pelo indice unico).

Falta nada de UI ou banco; o que estava pendente era o CTA, que entrou no X119.

## Correção de 02/12/2026 — a volta não estava ligada

A leitura ao reabrir uma campanha também tinha bug: `public.talkx_campaigns` não tem coluna `segment_ids`,
então `useCampaignEditor.ts:471` caía sempre no `segment_id` singular e reabrir uma campanha de 3 segmentos
mostrava 1 — salvar de novo apagava os outros 2. Fechado junto com o X057: a query de campanhas
(`src/hooks/integrations/useTalkX.ts:284`) passou a pedir o embed `talkx_campaign_segments(segment_id, position)`
e `comSegmentIdsDoEmbed` (`useTalkX.ts:128`) deriva a lista na ordem de `position`. Prova e testes no doc do X057.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Idem X057

## Dependências

X057

## Critério de aceite

- Seleção múltipla sem duplicar
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO
