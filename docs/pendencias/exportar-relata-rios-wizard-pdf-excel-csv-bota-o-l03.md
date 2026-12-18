# L-03 — Exportar relatórios (wizard, PDF, Excel, CSV, botão rápido)

- **Estado**: PARCIAL — CSV entregue em 13/12/2026; PDF/Excel/wizard pendentes de decisão do dono
- **Prioridade**: P2
- **Anexo**: 08 · **Seção**: 3.5 Relatórios e exportação

## Descrição e origem

Exportar relatórios (wizard, PDF, Excel, CSV, botão rápido).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.5 Relatórios e exportação).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: CSF 11.2–11.6 ✅, IMPROVEMENT P1.2 ✅
- **Existe hoje** (evidência da auditoria): AdvancedExportDialog, ExportButton, utils/exportReport removidos; getExportData desestruturado e nunca usado (src/components/reports/AdvancedReportsView.tsx:42); jspdf segue no package.json (:82-83)
- **Falta**: PDF, Excel e wizard de exportação — dependem de decisão do dono (LGPD/escopo), não de código
- **Verificação byte-a-byte**: conferido no código em 13/12/2026 — `getExportData()` (src/components/reports/useReportsData.ts:240-258) montava `{title, subtitle, generatedAt, columns, rows, summary}` e nenhum componente consumia (era o L-03 morto). `AdvancedExportDialog`/`ExportButton`/`utils/exportReport` não existem em `src/`. Anexo: 08 · 3.5

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Gestor não consegue tirar relatório para fora do sistema

## Dependências

decisão LGPD

## Critério de aceite

- CSF 11.2–11.6 ✅, IMPROVEMENT P1.2 ✅
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Entrega parcial (13/12/2026)

**CSV — entregue.** Botão "Exportar relatório em CSV" no cabeçalho de
`src/components/reports/AdvancedReportsView.tsx`, ao lado do filtro de agente:

- `src/utils/csvExport.ts` — `montarCsv` (puro), `nomeArquivoCsv` (slug + data), `baixarCsv`
  (Blob + BOM UTF-8 + separador `;` para o Excel pt-BR abrir em colunas).
- O botão consome `getExportData()`: cabeçalho `Data;Enviadas;Recebidas;Total`, uma linha por dia
  do período e o bloco de resumo (Total Enviadas/Recebidas, Novos Contatos, Agentes Ativos, Média por Dia).
- Fica `disabled` enquanto carrega, em erro ou sem dados no período.
- Não expõe dado pessoal: `getExportData()` só carrega contagens por dia, então não conflita com os
  bloqueios LGPD das outras telas.

**Testes**: `src/utils/__tests__/csvExport.test.ts` (5) e
`src/components/reports/__tests__/AdvancedReportsView.exportCsv.test.tsx` (2 — botão baixa o CSV com
BOM e cabeçalho; botão desabilitado sem dados). Suíte `src/components/reports/__tests__ src/utils/__tests__`
= 20 arquivos / 130 testes verdes.

**Pendente (decisão do dono)**: exportação PDF (`jspdf` já está no package.json), Excel e o wizard de
exportação com escolha de colunas/período. Nenhum deles tem componente hoje.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: DIVERGENTE
<!-- origem 3942 --> - **Falta**: decidir política (há bloqueios LGPD em outras telas) e religar ou retirar do doc
<!-- origem 3942 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3970 --> - **Em andamento**: PR #3919 (trata deste item; conferir o estado antes de refazer)
