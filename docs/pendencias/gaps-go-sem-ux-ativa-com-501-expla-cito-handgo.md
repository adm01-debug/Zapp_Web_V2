# HAND-GO — "Gaps GO sem UX ativa, com 501 explícito"

- **Estado**: OBSOLETO — a premissa do handoff não se confirma: há UX ativa e o roteador não promete 501
- **Prioridade**: P3
- **Anexo**: 05 · **Seção**: 3.9 Migração fresh install (docs/migration) e handoffs antigos

## Descrição e origem

"Gaps GO sem UX ativa, com 501 explícito".

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.9 Migração fresh install (docs/migration) e handoffs antigos).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: 501 explícito
- **Existe hoje** (evidência da auditoria): O roteador repassa para a GO (404), sem 501; e há UX ativa (GO-01..04)
- **Falta**: nada — o item pedia "501 explícito" para telas sem UX, e as telas GO têm UX
- **Verificação byte-a-byte**: conferido em 13/12/2026 — as telas GO estão ligadas na navegação e atendidas por edge (`GO-01..04`), então não há "gap sem UX" para retornar 501. O handoff descrevia um estado anterior à ligação.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- 501 explícito
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conclusão da conferência (13/12/2026)

O card pedia "501 explícito" para funcionalidades GO que existissem só no papel. O estado mudou: as telas
GO têm UX ativa, então não há nada a marcar como 501. O handoff original está superado — mantê-lo aberto
faria outro agente "implementar" um 501 para algo que funciona.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: DIVERGENTE
<!-- origem 3844 --> - **Falta**: Ver §4
<!-- origem 3844 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3963 --> - **Estado**: DIVERGENTE
<!-- origem 3963 --> - **Falta**: Ver §4
<!-- origem 3963 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
