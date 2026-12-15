# IA-142 — Origem de cada informação

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR 3504
  - Selo padronizado `InfoOriginBadge` (`src/components/ui/info-origin-badge.tsx`): "Gerado por IA" / "Calculado por regra" / "Informado manualmente" / "Importado", com data e detalhe no tooltip (abre pelo teclado); o gatilho é um `button` com `aria-label` (rótulo + data + detalhe), lido por leitor de tela.
  - Primeiro uso no "Previsão de Churn": cada linha mostra "Calculado por regra" (regra local ou heurística do servidor — `ai-churn-analysis` não chama modelo); o subtítulo deixou de dizer "análise preditiva".
  - Fora: título "Previsão de Churn" e botão "Análise IA" (texto de produto, decidir com o dono) e o selo nas demais telas com score.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Origem de cada informação.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Gerado/calculado/manual/importado
- **Existe hoje** (evidência da auditoria): Envelope com origem; UI não exibe
- **Falta**: Badge de origem
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Gerado/calculado/manual/importado
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR 3504
