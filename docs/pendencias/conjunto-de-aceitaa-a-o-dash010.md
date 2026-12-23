# DASH-010 — Conjunto de aceitação

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Conjunto de aceitação.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Cenários de transferência/reabertura/fila vazia
- **Existe hoje** (evidência da auditoria): Fixtures de 1.200 contatos no teste RLS
- **Falta**: ~~Cenários de transferência/reabertura~~ — reabertura já estava coberta (scripts/db-audit/dashboard-rls-authorization.test.sh, seed de duas closures no mesmo dia-SP); transferência e fila vazia fechados com o Bloco F (8 novos asserts F1-F8), rodado contra Postgres 17 descartável real — 48/48 asserts passando (40 pré-existentes + 8 novos).
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, RLS/permissões, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Cenários de transferência/reabertura/fila vazia
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026)
