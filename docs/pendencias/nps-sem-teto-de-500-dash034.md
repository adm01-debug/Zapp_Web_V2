# DASH-034 — NPS sem teto de 500

- **Estado**: NÃO IMPLEMENTADO
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

NPS sem teto de 500.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: NPS com todas as respostas
- **Existe hoje** (evidência da auditoria): .limit(500) (src/hooks/business/useNPSSurveys.ts:46)
- **Falta**: Agregação
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

NPS errado acima de 500 respostas

## Dependências

Nenhuma registrada.

## Critério de aceite

- NPS com todas as respostas
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## O que foi feito

**IMPLEMENTADO 29/11/2026 — aguarda `db push` da migration.**

- `supabase/migrations/20261129140000_dash034_nps_agregado_no_banco.sql` — função
  `nps_metrics(p_from, p_to)` (`SECURITY INVOKER`, `STABLE`) que devolve, sobre TODAS as
  respostas: `total_responses`, `promoters` (9-10), `passives` (7-8), `detractors` (0-6),
  `nps_score` e `avg_score`. Período é `[p_from, p_to)`. `GRANT` para `authenticated`,
  `REVOKE` de `PUBLIC, anon`. Idempotente (replay OK).
- `src/hooks/business/useNPSSurveys.ts` — `metrics` passou a vir de `nps_metrics()`; o
  cálculo local (sobre a lista de até 500) ficou só como último recurso quando a RPC
  falha, e nesse caso `isMetricTruncated` avisa. Novo hook `useNPSMetrics(periodDays)`.
- `src/components/nps/NPSDashboard.tsx` — o aviso de recorte só aparece em
  `isMetricTruncated` (antes ele aparecia sempre que a lista batia 500, mesmo com o
  indicador correto).
- `src/components/dashboard/SatisfactionMetrics.tsx` — o KPI de NPS do período deixou de
  filtrar no cliente sobre a lista truncada e passou a usar `useNPSMetrics(periodDays)`.

**Evidência (Postgres 16, base sintética de 1.200 respostas: 700/200/300):**

| | Total | NPS |
|---|---|---|
| `.limit(500)` (comportamento antigo) | 500 | 34 |
| `nps_metrics()` (novo) | 1200 | 33 |

- Contagem direta na tabela para o mesmo período devolveu exatamente os mesmos números.
- Base vazia → 0/0/0/0/0/0.0, sem divisão por zero.
- Rollback (`DROP FUNCTION`) confirmado.

**Testes:** `src/hooks/business` + `src/components/nps` + `src/components/dashboard` →
60 arquivos, **326 testes verdes**; `tsc` limpo; `lint-ratchet` sem dívida nova.
