# IA-190 — Decisão técnica de liberação

- **Estado**: NÃO IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Decisão técnica de liberação.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Liberar/bloquear por capacidade
- **Existe hoje** (evidência da auditoria): Nada
- **Falta**: Decisão de risco por capacidade de IA (reverificado 10/12/2026 — doc NÃO está desatualizado, confirmado pela reauditoria de 05/12/2026: ainda bloqueado pelo Bloco 19, IA-188/189 continuam abertos). Não é diff de código: exige terminar o golden-set de 200 casos (IA-188) + ensaio de carga/orçamento (IA-189), e então o dono decidir, por capacidade de IA, liberar ou bloquear com exceções aceitas registradas — nenhum agente deve tomar essa decisão de risco/produto sozinho.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Bloco 19

## Critério de aceite

- Liberar/bloquear por capacidade
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).