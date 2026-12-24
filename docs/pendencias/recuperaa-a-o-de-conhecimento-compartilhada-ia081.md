# IA-081 — Recuperação de conhecimento compartilhada

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Recuperação de conhecimento compartilhada.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Camada única com permissões
- **Existe hoje** (evidência da auditoria): chatbot-l1 usa RPC; ai-suggest-reply monta própria
- **Falta**: ~~Camada única~~ — as 3 funções de IA (chatbot-l1, ai-suggest-reply, automation-suggest-reply) já chamam a mesma RPC search_knowledge_base — ai-suggest-reply foi corrigido no commit 9c0a82cf42 (16/10/2026, depois da auditoria), mesmo fix que fechou o item-gêmeo IA-075 (✅ ENTREGUE). A RPC é SECURITY INVOKER (não DEFINER) desde a migration 20261007004545, respeitando a RLS de knowledge_base_articles — permissão única, não uma por ferramenta.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, RLS/permissões, functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Regras de acesso diferentes por ferramenta

## Dependências

Nenhuma registrada.

## Critério de aceite

- Camada única com permissões
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
