# X074 — Mapa de calor, top segmentos, ranking

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO (05/12/2026) — branch `claude/fix-x041-x075-rpc-ausentes-261205-1200`
  - O mapa de calor de **Envios** do relatório (tela 14) vem da RPC `talkx_campaign_heatmap` (campanha inteira, sem a amostra de 20 mil): hook `src/hooks/integrations/useTalkXCampaignHeatmap.ts`, usado em `TalkXCampaignReport.tsx`. Sem permissão (42501), com erro ou com fuso da campanha diferente do fuso da RPC (fixo America/Sao_Paulo), volta para a amostra do cliente.
  - O mapa de **Respostas** também passa a vir do servidor: a migration `20261205231000_x074_heatmap_hora_da_resposta.sql` acrescenta `responded_dow`/`responded_hour`/`responded` por célula (respostas contadas pela hora de `replied_at`), sem mexer em `dow/hour/sent/delivered/replied`. O hook ganhou a métrica `responded` e `talkxHeatmapHasRespondedBuckets`, e `TalkXCampaignReport.tsx` usa `serverRepliedGrid` na métrica Respostas. RPC anterior à X074 (sem `responded_*`) → cai na amostra, em vez de mostrar grade zerada.
  - Falta: cliques seguem na amostra (o evento vive em `talkx_links`/`talkx_link_clicks`, sem RPC de mapa por hora). Ranking e top segmentos já estavam ligados no Analytics.
  - Testes: `scripts/db-audit/x074-heatmap-hora-resposta.test.sh` (7 blocos, PostgreSQL 17 descartável, roda no `db-guard`), `src/hooks/integrations/__tests__/useTalkXCampaignHeatmap.test.tsx` (11) e `src/components/talkx/report/__tests__/TalkXCampaignReport.test.tsx`.
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)

## Descrição e origem

Mapa de calor, top segmentos, ranking.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: 3 RPCs
- **Existe hoje** (evidência da auditoria): Nada
- **Falta**: RPCs — RPCs entregues (`talkx_campaign_heatmap` com `responded_*`; ranking e top segmentos já ligados no Analytics); só o mapa de Cliques permanece na amostra.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Analytics sem "melhor horário"

## Dependências

X057

## Critério de aceite

- 3 RPCs
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO (05/12/2026) — branch `claude/fix-x041-x075-rpc-ausentes-261205-1200`
