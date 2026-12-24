# IA-070 — Detectar análise desatualizada

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3506
  - A edge grava em `coverage` a impressão digital do recorte (`lastMessageAt`, `lastMessageId`, `fingerprint` FNV-1a) via `fingerprintConversationContext` (schemas.ts); o envelope `context` não mudou.
  - No front, `analysisFreshness.ts` compara a análise exibida com as mensagens do recorte visível: aviso "Desatualizada — N mensagens novas" acima das abas e rótulo por item no Histórico (análises antigas caem para `analyzed_at`/`created_at`).
  - Fora: não há reanálise automática (o botão "Reanalisar conversa" segue manual); análises antigas sem `lastMessageAt` podem dar falso negativo se uma mensagem chegou durante o processamento.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Detectar análise desatualizada.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Fingerprint e rótulo "desatualizada"
- **Existe hoje** (evidência da auditoria): Versão de contexto atômica na gravação (20261006160117_ai_context_version_atomic_persist.sql)
- **Falta**: Fingerprint + rótulo na UI
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Análise velha parece atual

## Dependências

Nenhuma registrada.

## Critério de aceite

- Fingerprint e rótulo "desatualizada"
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3506) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3506
