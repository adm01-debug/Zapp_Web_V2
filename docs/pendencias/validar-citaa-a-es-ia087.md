# IA-087 — Validar citações

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR 3504
  - `chatbot-l1` injeta cada artigo com `[KB:<id> v:<updated_at>]` e pede `matched_article_id`; `_shared/ai-citations.ts` só aceita id de artigo injetado nesta chamada. A resposta devolve `matched_article` (título do banco), `matched_article_id`, `matched_article_version` e `citation_invalid`; citação inválida vira null + log, sem calar o bot; ausência escrita como `""`, `"null"` ou `"none"` conta como "não citou", não como inválida (`isCitationAbsent`).
  - "Versão" = `updated_at` do artigo — substituto até a versão com aprovação (IA-082, com DDL).
  - Fora: transferir/bloquear resposta por citação inválida (decisão de produto) e mostrar a citação na UI (não há consumidor hoje).
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Validar citações.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: IDs/versões verificáveis
- **Existe hoje** (evidência da auditoria): Chatbot só injeta título/conteúdo
- **Falta**: Validador
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Citação inventada aceita

## Dependências

IA-082

## Critério de aceite

- IDs/versões verificáveis
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR 3504
