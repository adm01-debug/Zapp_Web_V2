# DASH-036 — Ativas com DISTINCT no servidor

- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Ativas com DISTINCT no servidor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Contagem distinta
- **Existe hoje** (evidência da auditoria): .limit(5000) + distinct no cliente (useRealtimeDashboard.ts:170)
- **Falta**: nada.
- **Reverificado (12/12/2026) — entregue**: a RPC `public.dashboard_active_conversations(p_since, p_agent_id)` existe em produção (migration `20261204100000_dash036_contagem_ativas.sql`) e faz a contagem distinta no servidor: `count(DISTINCT m.contact_id)` sobre `messages`. O `useRealtimeDashboard` passou a chamá-la (ver `src/hooks/analytics/__tests__/useRealtimeDashboard.escopo.test.tsx:108`), substituindo o `.limit(5000)` + `distinct` no cliente, que truncava a contagem para bases grandes.
- **Verificação byte-a-byte**: `pg_proc.prosrc` da função em produção confirma `count(DISTINCT m.contact_id)` com filtro `m.contact_id IS NOT NULL` e recorte opcional de agente.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Subconta em pico

## Dependências

Nenhuma registrada.

## Critério de aceite

- Contagem distinta
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: IMPLEMENTADO
- **Falta**: nada.
- **Reverificado (12/12/2026) — entregue**: a RPC `public.dashboard_active_conversations(p_since, p_agent_id)` existe em produção (migration `20261204100000_dash036_contagem_ativas.sql`) e faz a contagem distinta no servidor: `count(DISTINCT m.contact_id)` sobre `messages`. O `useRealtimeDashboard` passou a chamá-la (ver `src/hooks/analytics/__tests__/useRealtimeDashboard.escopo.test.tsx:108`), substituindo o `.limit(5000)` + `distinct` no cliente, que truncava a contagem para bases grandes.
- **Verificação byte-a-byte**: `pg_proc.prosrc` da função em produção confirma `count(DISTINCT m.contact_id)` com filtro `m.contact_id IS NOT NULL` e recorte opcional de agente.
