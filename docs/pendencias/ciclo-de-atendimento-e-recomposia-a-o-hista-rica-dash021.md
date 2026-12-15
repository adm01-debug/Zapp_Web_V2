# DASH-021 — Ciclo de atendimento e recomposição histórica

- **Estado**: NÃO IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Ciclo de atendimento e recomposição histórica.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Atendimento ≠ contato; backfill
- **Existe hoje** (evidência da auditoria): Nada
- **Falta**: Backfill é impossível com o dado atual (reverificado 10/12/2026 — `conversation_ownership` só guarda posse ATUAL, 0 linhas em produção; `audit_logs` tem 21 ações, nenhuma de assign/transfer com granularidade histórica; nenhuma fonte da qual reconstruir ciclos passados. PR #3780 ("DASH-021" no título) é sobre outra coisa — grava `resolved_at` de SLA, não posse histórica). Decisão do dono: criar log de eventos de atendimento daqui para frente (sem backfill do passado) ou aceitar a lacuna.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Atendimento ≠ contato; backfill
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Aplicado em produção (12/12/2026)

`20261209120000_dash021_desfecho_resolucao_sla.sql` estava mergeada e **não aplicada** (drift). Aplicada
via MCP: RPC `record_sla_resolution_outcome(uuid, timestamptz)`, trigger `trg_sla_desfecho_resolucao`
em `contacts` e o backfill de `conversation_sla` — **6 linhas** afetadas no apply. Os dois objetos
existem em produção e a migration está registrada em `supabase_migrations.schema_migrations`.

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
## Aplicado em produção (12/12/2026)
`20261209120000_dash021_desfecho_resolucao_sla.sql` estava mergeada e **não aplicada** (drift). Aplicada
via MCP: RPC `record_sla_resolution_outcome(uuid, timestamptz)`, trigger `trg_sla_desfecho_resolucao`
em `contacts` e o backfill de `conversation_sla` — **6 linhas** afetadas no apply. Os dois objetos
existem em produção e a migration está registrada em `supabase_migrations.schema_migrations`.
