# OBS-2 — View slo_inbound_latency_daily

- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 07 · **Seção**: 3.8 LGPD, backup, observabilidade e segurança operacional

## Descrição e origem

View slo_inbound_latency_daily.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.8 LGPD, backup, observabilidade e segurança operacional).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: p50/p95 diário
- **Existe hoje** (evidência da auditoria): não existia no catálogo em 12/10/2026.
- **Falta**: nada.
- **Reverificado (12/12/2026) — entregue**: `supabase/migrations/20261204130000_obs2_slo_inbound_latency_daily.sql` criou `public.slo_inbound_latency_daily`; a view existe em produção (`information_schema.views`) e está no `supabase/schema-catalog.json`. Colunas conferidas por `pg_get_viewdef`: `dia` (fuso `America/Sao_Paulo`), `respondidas`, `latencia_media_s`, `latencia_p50_s`, `latencia_p90_s`, `latencia_p95_s`, `latencia_maxima_s`, `estouradas` e percentual dentro do SLA, calculadas por `percentile_cont` sobre `conversation_sla`.
- **Verificação byte-a-byte**: a view agrega só primeira resposta medida (`first_message_at` e `first_response_at` não nulos e `first_response_at >= first_message_at`), o que evita latência negativa.

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

SLO de latência sem histórico

## Dependências

Nenhuma registrada.

## Critério de aceite

- p50/p95 diário
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: NÃO IMPLEMENTADO
<!-- origem 3844 --> - **Existe hoje** (evidência da auditoria): não existe no catálogo
<!-- origem 3844 --> - **Falta**: Criar
<!-- origem 3844 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3963 --> - **Estado**: NÃO IMPLEMENTADO
<!-- origem 3963 --> - **Existe hoje** (evidência da auditoria): não existe no catálogo
<!-- origem 3963 --> - **Falta**: Criar
<!-- origem 3963 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
