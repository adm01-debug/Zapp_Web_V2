# RES-LIMPEZA - Componentes sem uso

- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 02 - **Seção**: 3.8 Resíduos/débitos do Dashboard e auditoria A11Y

## Descrição e origem

Componentes sem uso.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.8 Resíduos/débitos do Dashboard e auditoria A11Y).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Remover órfãos
- **Auditoria apontou**: `RealtimeMetricsPanel` removido; `DraggableWidgetContainer.tsx`/`WidgetConfigSheet.tsx` órfãos (0 imports fora deles).

### Conferência de 13/12/2026 (contra a `main`)

- `RealtimeMetricsPanel` — `grep -rn` em `src/`: **0 ocorrências**. Já removido.
- `WidgetConfigSheet` — **não é mais órfão**: importado em `src/components/dashboard/DashboardView.tsx:47` e montado em `:216` (customização da Visão Geral). Só era órfão porque `DraggableWidgetContainer` era o único consumidor, e esse nunca foi usado.
- `DraggableWidgetContainer` — **0 imports** fora do próprio arquivo. Único órfão real. Removido.

## Entrega

- `src/components/dashboard/DraggableWidgetContainer.tsx` removido. O arquivo tinha 9 KB e um único `export function DraggableWidgetContainer`; nenhum teste o referenciava (`grep` em `src/**/__tests__`: 0).
- `WidgetConfigSheet` **ficou** — é o componente de configuração de widget da Visão Geral e está ligado.
- Conteúdo preservado no histórico do git (`git log -- src/components/dashboard/DraggableWidgetContainer.tsx`), conforme protocolo §5.

## Camadas afetadas

UI

## Critério de aceite

- Remover órfãos — **cumprido**: os dois itens apontados pela auditoria estão resolvidos (um ligado, um removido).
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas da main preservadas na consolidacao (resgate 2026-12-19): -->
# RES-LIMPEZA — Componentes sem uso
- **Estado**: PARCIAL
- **Anexo**: 02 · **Seção**: 3.8 Resíduos/débitos do Dashboard e auditoria A11Y
- **Existe hoje** (evidência da auditoria): RealtimeMetricsPanel removido; DraggableWidgetContainer.tsx/WidgetConfigSheet.tsx órfãos (0 imports fora deles)
- **Falta**: Remover ou ligar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
## Regras de negócio aplicáveis
Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
## Raio de impacto
—
## Dependências
Nenhuma registrada.
- Remover órfãos
