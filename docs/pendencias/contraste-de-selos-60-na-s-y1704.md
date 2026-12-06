# Y17-04 — Contraste de selos (60 nós)

- **Estado**: ✅ JÁ PRONTO (29/11/2026)
- **Prioridade**: P1
- **Anexo**: 05 · **Seção**: 3.4 Filas, SLA, War Room e Distribuição

## Descrição e origem

Contraste de selos (60 nós).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.4 Filas, SLA, War Room e Distribuição).

- **Estado**: ✅ JÁ PRONTO (29/11/2026)
- **Evidência (29/11/2026)**: medidos os selos de "Taxa Atrib." de
  `src/components/queues/QueuesComparisonDashboard.tsx:258-270` (contraste WCAG calculado a partir de
  `src/styles/tokens.css`):
  - `text-success` sobre `bg-success/10` — claro **5,13:1** / escuro **5,53:1** (passa, nada a fazer).
  - `text-warning` sobre `bg-warning/10` — escuro 6,8:1 passa, mas como TEXTO de selo usava o
    preenchimento (L50 no claro = 2,1:1). Trocado por `text-warning-text` (par de texto de estado):
    claro **5,01:1** / escuro 6,8:1.
  - `text-destructive` sobre `bg-destructive/10` — escuro **3,38:1** (REPROVAVA). Trocado por
    `text-destructive-text` (`354 75% 68%`, par de texto do tema escuro): claro 5,88:1 / escuro **5,9:1**.

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: ≥ 4,5:1
- **Existe hoje** (evidência da auditoria): Relatório Y17:168
- **Falta**: Tokens
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Baixa visão

## Dependências

Nenhuma registrada.

## Critério de aceite

- ≥ 4,5:1
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).