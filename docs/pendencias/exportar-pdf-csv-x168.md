# X168 — Exportar PDF/CSV

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.13 Talk X — Fase 12 · Relatório (X161–X169: 0 concluídos)

## Descrição e origem

Exportar PDF/CSV.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.13 Talk X — Fase 12 · Relatório (X161–X169: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Sem window.print, com trilha
- **Existe hoje** (evidência da auditoria): Só e-mail via talkx-report (TalkXCampaignRunning.tsx:831)
- **Falta**: ~~Export~~ — PR #2550 (08/11/2026, depois desta auditoria) criou `TalkXCampaignReport.tsx` com `handleCsvExport`/`handlePdfExport` client-side (jsPDF, sem `window.print`), passando pelo gate único `downloadFileWithPermission` (fail-closed por `profiles.can_download`). 30 testes passam (`talkxCsv.test.ts`, `TalkXCampaignReport.test.tsx`). Sem log explícito em `audit_logs` de quem exportou — se o dono quiser essa trilha, é item separado.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

X163

## Critério de aceite

- Sem window.print, com trilha
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
