# DASH-035 — Heatmaps agregados no banco

- **Estado**: ✅ ENTREGUE (núcleo, reverificado em 09/12/2026)
- **Reverificado (09/12/2026)**: `messages_daily_counts` (`supabase/migrations/20261129150000_dash035_heatmap_agregado_no_banco.sql`) e `messages_heatmap_day_hour` (`20261206233000_dash035_heatmap_dia_hora.sql`) já estão no banco oficial; `src/components/dashboard/ActivityHeatmap.tsx:70` e `src/components/dashboard/ConversationHeatmap.tsx:63` chamam as RPCs e `DashboardView.tsx:336,339` os renderiza. O "aguarda db push" abaixo está desatualizado.
  Resíduo: o heatmap de relatórios (`src/components/reports/ConversationHeatmap.tsx:50`, usado em `AdvancedReportsView.tsx:180`) ainda lê `messages` cru por `fetchAllRows` (teto de 100 páginas, dia/hora no fuso do navegador); coberto por outra PR. Testes e banco ao vivo não reexecutados nesta reverificação.
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Heatmaps agregados no banco.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Buckets dia/hora no servidor
- **Existe hoje** (evidência da auditoria): ActivityHeatmap.tsx:63 lê messages cru 90–365 dias (corta em 1.000 linhas)
- **Falta**: RPC de buckets
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Mapa de calor anual mostra só 1.000 mensagens

## Dependências

Nenhuma registrada.

## Critério de aceite

- Buckets dia/hora no servidor
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## O que foi feito

**IMPLEMENTADO 29/11/2026 — aguarda `db push` da migration.**

- `supabase/migrations/20261129150000_dash035_heatmap_agregado_no_banco.sql` — função
  `messages_daily_counts(p_from, p_to)` que devolve uma linha por dia
  (`dia date`, `total bigint`), no fuso `America/Sao_Paulo`. `GRANT` para `authenticated`,
  `REVOKE` de `PUBLIC, anon`.
- `src/components/dashboard/ActivityHeatmap.tsx` — parou de carregar `messages.created_at`
  do período inteiro para contar no navegador; agora chama a RPC. Os limiares de nível
  (0/20/50/80) continuam no componente.
- `src/components/dashboard/__tests__/ActivityHeatmap.paginacao.test.tsx` — reescrito:
  falha o teste se o componente voltar a ler `messages` linha a linha.

**Evidência (Postgres 16):**

- 100.010 mensagens distribuídas em 1 ano → a função devolve **366 linhas** com soma
  **100.010** (contagem direta idêntica). Antes, eram dezenas de milhares de linhas por
  carregamento, com corte silencioso em 100 páginas × 1.000 do `fetchAllRows`.
- 02:00 UTC de 29/11 = 23:00 de 28/11 em São Paulo → agrupado em `2026-11-28`.
- Rollback (`DROP FUNCTION`) confirmado.

**Testes:** suíte `src/components/dashboard` + `src/hooks/business` + `src/components/nps`
→ 60 arquivos, **326 testes verdes**; `tsc` limpo; `lint-ratchet` sem dívida nova.
