# DASH-014 — Histórico por autoria × RLS

- **Estado**: NÃO IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Histórico por autoria × RLS.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Atribuição histórica sem vazar
- **Existe hoje** (evidência da auditoria): Nada
- **Falta**: RLS por autor histórico (reverificado 10/12/2026 — o candidato mais próximo (RPCs do DASH-022, `sla_first_response_by_actor`/`sla_first_response_metrics`) é SECURITY INVOKER e depende 100% da RLS de base, que escopa por DONO ATUAL do contato (`get_visible_agent_ids`), não por quem foi o autor histórico — gap real confirmado via `pg_get_functiondef`/`db_list_policies` em produção. DASH-022 (dependência deste item) ainda está PARCIAL, com PR #3787 aberta não mergeada. Depende de DASH-022 fechar primeiro.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, RLS/permissões, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

DASH-022

## Critério de aceite

- Atribuição histórica sem vazar
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).