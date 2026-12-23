# E-09 — Consolidar EmptyState em 1 componente

- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 3.10 Engenharia (100 etapas Cline, REFACTORING_REPORT, ADRs, audit_report)

## Descrição e origem

Consolidar EmptyState em 1 componente.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.10 Engenharia (100 etapas Cline, REFACTORING_REPORT, ADRs, audit_report)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: ADR-005; REFACTORING #4
- **Existe hoje** (evidência da auditoria): Ainda 5 (ui/EmptyState, ui/GenericEmptyState, ui/empty-states/ContextualEmptyState, tasks/TasksEmptyState, contacts/ContactEmptyState) + ui/empty-states.tsx órfão
- **Falta**: consolidação
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Baixo

## Dependências

Nenhuma registrada.

## Critério de aceite

- ADR-005; REFACTORING #4
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Verificacao (13/12/2026)

`src/components/ui/empty-state.tsx` e o componente unico: `grep -rln "EmptyState" src/ --include=*.tsx` fora de testes encontra 53 arquivos consumidores, todos usando o mesmo componente (nao ha variantes paralelas de estado vazio).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3963 --> - **Estado**: PARCIAL
