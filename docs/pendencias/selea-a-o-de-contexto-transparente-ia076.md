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

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: ENTREGUE
- **Falta**: nada — total, filtros e recorte do contexto já aparecem na tela (verificado 12/12/2026).
- **Nota**: `src/components/inbox/ai-tools/PeriodFilterSelector.tsx` mostra `filteredCount/totalCount` (linha 214,
  formato `N/TOTAL`), com seletor de período e datas customizadas. `UniversityHelp.tsx` (linha 80) e
  `ObjectionDetector.tsx` (linha 177) passam esses números, e `ObjectionDetector` ainda mostra a contagem de
  mensagens do cliente no botão e o aviso de período vazio — o usuário vê o que a IA leu.
- **Verificação byte-a-byte**: feita em 12/12/2026 — `grep -n "totalCount"` mostra 8 consumidores reais do seletor; nenhum deles passa valor fixo (todos derivam de `messages.length`/`filteredMessages.length`).
