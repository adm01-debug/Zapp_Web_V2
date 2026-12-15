# DASH-034 — NPS sem teto de 500

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

NPS sem teto de 500.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`NÃO IMPLEMENTADO`) vinha da auditoria de
12/10/2026 e **não foi reverificado desde então**. A entrega foi feita depois, por outra
sessão, e o documento ficou para trás.

- **Lacuna que o documento declarava**: Agregação
- **Prova de hoje**: A função já está no banco oficial tnnnlkbymytvtqngbbqh: pg_proc traz public.nps_metrics(p_from timestamptz, p_to timestamptz), prosecdef=false (INVOKER), provolatile='s' (STABLE), EXECUTE para authenticated=true e anon=false — ou seja o `db push` pendente no doc já ocorreu. Ligada ponta a ponta: src/hooks/business/useNPSSurveys.ts:43 e :128 chamam supabase.rpc('nps_metrics'); :208 define isMetricTruncated só quando a RPC falha; src/components/nps/NPSDashboard.tsx:46,144 consome metrics e o aviso; src/components/dashboard/SatisfactionMetrics.tsx:7,52 usa useNPSMetrics(periodDays) em vez de filtrar a lista truncada. Migration versionada em supabase/migrations/20261129140000_dash034_nps_agregado_no_banco.sql. Testes cobrindo o comportamento: src/components/dashboard/__tests__/SatisfactionMetrics.truncamento.test.tsx, SatisfactionMetrics.serieNps.test.tsx e src/hooks/business/__tests__/useNPSSurveys.falha.test.tsx. O .limit(500) que resta vale só para a LISTA de respostas, não para o indicador.

Conferido por reverificação com refutação adversarial: a afirmação "já está pronto" foi
submetida a duas lentes independentes (ligação ponta a ponta e cobertura do escopo) e
**nenhuma conseguiu derrubá-la**. Um item cujo componente existisse sem estar ligado, ou
cuja entrega cobrisse só parte do critério de aceite, teria voltado para "ainda falta".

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
