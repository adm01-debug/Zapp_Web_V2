# IA-076 — Seleção de contexto transparente

- **Estado**: ENTREGUE
- **Prioridade**: P3
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Seleção de contexto transparente.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Mostrar mensagens enviadas ao modelo
- **Existe hoje** (evidência da auditoria): Seleção em UniversityHelp/ObjectionDetector
- **Falta**: nada — total, filtros e recorte do contexto já aparecem na tela (verificado 12/12/2026).
- **Nota**: `src/components/inbox/ai-tools/PeriodFilterSelector.tsx` mostra `filteredCount/totalCount` (linha 214,
  formato `N/TOTAL`), com seletor de período e datas customizadas. `UniversityHelp.tsx` (linha 80) e
  `ObjectionDetector.tsx` (linha 177) passam esses números, e `ObjectionDetector` ainda mostra a contagem de
  mensagens do cliente no botão e o aviso de período vazio — o usuário vê o que a IA leu.
- **Verificação byte-a-byte**: feita em 12/12/2026 — `grep -n "totalCount"` mostra 8 consumidores reais do seletor; nenhum deles passa valor fixo (todos derivam de `messages.length`/`filteredMessages.length`).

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

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Estado**: PARCIAL  <!-- main -->
- **Falta**: Exibir total/filtros/limite  <!-- main -->
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).  <!-- main -->

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: PARCIAL
<!-- origem 3942 --> - **Falta**: Exibir total/filtros/limite
<!-- origem 3942 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3970 --> - **Em andamento**: PR #3853 (trata deste item; conferir o estado antes de refazer)
