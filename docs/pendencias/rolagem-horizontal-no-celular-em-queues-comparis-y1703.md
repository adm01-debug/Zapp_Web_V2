# Y17-03 — Rolagem horizontal no celular em /queues/comparison

- **Estado**: ✅ JÁ PRONTO (29/11/2026)
- **Prioridade**: P1
- **Anexo**: 05 · **Seção**: 3.4 Filas, SLA, War Room e Distribuição

## Descrição e origem

Rolagem horizontal no celular em /queues/comparison.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.4 Filas, SLA, War Room e Distribuição).

- **Estado**: ✅ JÁ PRONTO (29/11/2026)
- **Evidência (29/11/2026)**: `src/components/queues/QueuesComparisonDashboard.tsx:220` — a tabela
  "Detalhamento por Fila" agora fica em `<ScrollArea className="h-[300px] overflow-x-auto">`; o `<Table>`
  (`src/components/ui/table.tsx:7`) já envolve a tabela num `div` com `overflow-auto`, então as 9 colunas
  rolam no próprio card em vez de estourar o viewport do celular. Sem valor fixo de largura: `w-full` + reflow.

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Reflow
- **Existe hoje** (evidência da auditoria): Relatório Y17:151
- **Falta**: Cards/overflow contido
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Comparação de filas quebra no celular

## Dependências

Nenhuma registrada.

## Critério de aceite

- Reflow
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).