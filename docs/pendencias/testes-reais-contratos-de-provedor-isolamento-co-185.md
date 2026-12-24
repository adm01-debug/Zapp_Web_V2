# 185 — Testes reais, contratos de provedor, isolamento, concorrência

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3509
  - Cancelamento durante a geração: testes de desmontar com a resposta em voo (sucesso e falha) em `AISuggestions`, `ConversationSummary`, `AIConversationAssistant` e `useObjectionDetector`; duplo clique com a geração em voo faz 1 chamada nos 3 componentes.
  - `useObjectionDetector` não tinha guarda de desmontagem (o teste falhou antes): ganhou o mesmo `invalidate` no desmonte que o `AISuggestions` já usa.
  - Fora: desmonte durante o `await refetch()` do `AIConversationAssistant` ainda dispara alerta/toast — decidir se deve é regra de negócio; duas abas com a mesma `dedupe_key` já eram cobertas em `useGoalNotifications.idempotencia.test.tsx`.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Testes reais, contratos de provedor, isolamento, concorrência.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Matriz completa
- **Existe hoje** (evidência da auditoria): Muitos contratos em tests/contracts/ai-.ts
- **Falta**: Completar matriz
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Matriz completa
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3509) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3509
