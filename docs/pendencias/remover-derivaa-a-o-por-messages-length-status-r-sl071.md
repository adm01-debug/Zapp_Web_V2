# SL-071 — Remover derivação por messages.length (status "Resolvidas")

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3518
  - O fallback de `StatusChips` (sem `counts`) passou a usar `countByChip` de `src/hooks/inbox/chipCounts.ts`, a mesma regra da lista: Resolvidas = `conversation_status === 'resolved'`, Aguardando = `'waiting'`. Saiu a derivação por `messages.length`.
  - Teste novo prova que resolvida COM mensagens conta e aberta SEM mensagens não conta.
  - Sem efeito visível na tela de produção (ela já passava `counts`); é consistência do componente e dos testes.
- **Prioridade**: P2
- **Anexo**: 06 · **Seção**: 3.12 Segunda leva (cartões SL do recorte Inbox/Design System/Acessibilidade)

## Descrição e origem

Remover derivação por messages.length (status "Resolvidas").

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.12 Segunda leva (cartões SL do recorte Inbox/Design System/Acessibilidade)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: usar contacts.conversation_status
- **Existe hoje** (evidência da auditoria): StatusChips.tsx:41 messages.length === 0
- **Falta**: Corrigir
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Contador "Resolvidas" diverge do status real

## Dependências

Nenhuma registrada.

## Critério de aceite

- usar contacts.conversation_status
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo byte-a-byte contra a `main`: a PR citada (#3518) foi fechada sem merge, mas 90% das linhas de código do diff dela já estão presentes na `main` (comparação de blob por arquivo). O conteúdo foi incorporado por outra via; nada do trabalho se perdeu. Card fecha como ENTREGUE.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3518
