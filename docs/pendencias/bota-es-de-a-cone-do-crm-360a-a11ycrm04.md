# A11Y-CRM-04 — Botões de ícone do CRM 360°

- **Estado**: ENTREGUE — IMPLEMENTADO (29/11/2026)
- **Prioridade**: P1
- **Anexo**: 04 · **Seção**: 3.11 Auditorias Y14 (a11y), Y24 (RLS) e W4 (performance) — sem correção versionada

## Descrição e origem

Botões de ícone do CRM 360°.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.11 Auditorias Y14 (a11y), Y24 (RLS) e W4 (performance) — sem correção versionada).

- **Estado**: ✅ JÁ PRONTO (29/11/2026)
- **Evidência (29/11/2026)**: 18 `<SelectTrigger>` sem nome acessível corrigidos com `aria-label`
  (o `<Label>` ao lado, sem `htmlFor`, não nomeava o combobox). Arquivos:
  `TalkXSuppression.tsx:776,844`, `TalkXTemplateTestDialog.tsx:153,170`,
  `TalkXOperationalTimeline.tsx:108`, `TalkXWizardDelivery.tsx:85`, `TalkXContactSelector.tsx:146`,
  `PlaybooksManager.tsx:359`, `SkillBasedRoutingSettings.tsx:215,268,305,355`,
  `GeoBlockingPanel.tsx:178`, `AuditLogDashboard.tsx:156,171`,
  `AutomationEditorDialog.tsx:181,212`, `AutomationsManager.tsx:83`,
  `ScheduledReportsManager.tsx:124,141,148`, `TemplateEditorDialog.tsx:120`,
  `TemplatesWithVariables.tsx:86`, `ContactAdvancedFilters.tsx` (5 filtros),
  `CRMFiltersPanel.tsx` (3 filtros), `AdvancedCRMSearch.tsx:86`, `ContactForm.tsx:261`.
  Ratchet novo `src/__tests__/a11y/select-names.test.ts` varre `src/components` e `src/pages`:
  falha se qualquer `<SelectTrigger>` ficar sem `aria-label`, `aria-labelledby` ou `<label htmlFor>`
  correspondente. 22 testes de a11y verdes.

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: aria-label
- **Existe hoje** (evidência da auditoria): DataExplorerTable.tsx:93,157,158
- **Falta**: —
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Implementado (29/11/2026) — conferido no código

Todos os controles de ícone do explorador do CRM 360° já tinham nome acessível:

- `src/components/crm360/DataExplorerTable.tsx:87` — `aria-label="Limpar busca"`.
- `src/components/crm360/DataExplorerTable.tsx:96` — `aria-label="Itens por página"`.
- `src/components/crm360/DataExplorerTable.tsx:104` — `aria-label="Atualizar"`.
- `src/components/crm360/DataExplorerTable.tsx:173` — `aria-label="Página anterior"`.
- `src/components/crm360/DataExplorerTable.tsx:174` — `aria-label="Próxima página"`.

`src/components/contacts/ContactAdvancedFilters.tsx` recebeu o que faltava nesta rodada (item A11Y-CRM-03): os 5 selects
(Empresa, Cargo, Etiqueta, Período, Sentimento) ganharam `aria-label` porque o `Label` visual não está associado por
`htmlFor`. Verificado: `tsc --noEmit -p tsconfig.app.json` limpo e `vitest run src/components/contacts` → 440/440.

## Critério de aceite

- aria-label
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (29/11/2026)
