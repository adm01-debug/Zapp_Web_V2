# IA-076 — Seleção de contexto transparente

- **Estado**: PARCIAL
- **Em andamento**: PR #3853 (trata deste item; conferir o estado antes de refazer)
- **Prioridade**: P3
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Seleção de contexto transparente.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Mostrar mensagens enviadas ao modelo
- **Existe hoje** (evidência da auditoria): Seleção em UniversityHelp/ObjectionDetector
- **Falta**: Exibir total/filtros/limite
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Usuário não sabe o que a IA leu

## Dependências

Nenhuma registrada.

## Critério de aceite

- Mostrar mensagens enviadas ao modelo
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).