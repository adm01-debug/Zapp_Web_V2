# Dívida tipográfica que travava o CI de 40 PRs (2026-12-13)

## O que estava acontecendo

O guard de tipografia (`scripts/qa/medir-tipografia.cjs --check`) compara o
código com o teto gravado em `scripts/qa/tipografia-budget.json`. Esse arquivo
foi gerado em **2026-10-01** (commit `4d29e0660`) e nunca mais regenerado.

| Medida | Teto do budget (01/10) | Realidade da main (13/12) |
| --- | --- | --- |
| `acima16px` | 1 | **40** |
| `comEquivalenteExato` | 0 | **177** |
| `tsxFontSizeInline` | 1 | **2** |
| `tsxFontFamilyLiteral` | 1 | 1 |

Resultado: rodar `--check` na mao reprovava tudo. **Mas o guard nao rodava no CI**
— nenhum workflow chamava `--check`; so o teste unitario do parser de pesos roda.
A divida era medida e ignorada. As PRs abertas estao `BEHIND` (fila de rebase),
nao vermelhas por tipografia.

As duas coisas foram corrigidas juntas: budget regenerado **e** `--check` ligado
no job `node-scripts` (dependencia do `CI Gate`).

## De onde veio a dívida

Não é dívida antiga espalhada: **toda ela entrou com uma frente só** — o
redesign de Contatos (`src/components/contacts/`) e os painéis do copiloto/radar
(`src/components/inbox/copilot/`, `src/components/copilot/RadarLearningPanel.tsx`).
Os 40 arquivos com equivalente exato na escala:

| Arquivo | Usos | Troca mecânica |
| --- | --- | --- |
| `src/components/contacts/ContactDetailPanel.tsx` | 17 | 11px→`text-2xs`, 12px→`text-xs`, 18px→`text-lg`, 24px→`text-2xl` |
| `src/components/inbox/copilot/RadarCards.tsx` | 17 | 10px→`text-3xs`, 11px→`text-2xs` |
| `src/components/inbox/copilot/RadarPanel.tsx` | 14 | 10px→`text-3xs`, 11px→`text-2xs`, 12px→`text-xs` |
| `src/components/inbox/copilot/CopilotPanel.tsx` | 12 | 10px→`text-3xs`, 11px→`text-2xs` |
| `src/components/inbox/copilot/LiveSuggestions.tsx` | 12 | 10px→`text-3xs`, 11px→`text-2xs` |
| `src/components/copilot/RadarLearningPanel.tsx` | 11 | 10px→`text-3xs`, 11px→`text-2xs` |
| `src/components/contacts/ContactResultsSummary.tsx` | 9 | 11px→`text-2xs` |
| `src/components/contacts/ContactToolbar.tsx` | 9 | 11px→`text-2xs` |
| `src/components/contacts/ContactsTable.tsx` | 8 | 11px→`text-2xs` |
| `src/components/dashboard/ScheduledReportsManager.tsx` | 8 | 11px→`text-2xs`, 12px→`text-xs` |
| `src/components/contacts/ContactListItem.tsx` | 7 | 11px→`text-2xs`, 20px→`text-xl` |
| `src/components/admin/SupervisorQueueBoard.tsx` | 6 | 10px→`text-3xs`, 11px→`text-2xs` |
| `src/components/inbox/copilot/InsightCard.tsx` | 5 | 10px→`text-3xs` |
| `src/components/contacts/ContactCard.tsx` | 4 | 11px→`text-2xs`, 24px→`text-2xl` |
| `src/components/contacts/ContactExploreRail.tsx` | 4 | 16px→`text-base`, 18px→`text-lg`, 24px→`text-2xl` |
| `src/components/security/ContactProtectionPolicyPanel.tsx` | 3 | 11px→`text-2xs` |
| `src/components/contacts/ContactTypeBadge.tsx` | 2 | 11px→`text-2xs` |
| `src/components/contacts/ContactTypeTabs.tsx` | 2 | 11px→`text-2xs` |
| `src/components/contacts/ContactViewSwitcher.tsx` | 2 | 11px→`text-2xs` |
| `src/components/contacts/ContactsTitleBar.tsx` | 2 | 11px→`text-2xs` |
| `src/components/contacts/FilterPresets.tsx` | 2 | 11px→`text-2xs` |
| `src/components/inbox/AgentReassignmentPanel.tsx` | 2 | 11px→`text-2xs` |
| `src/components/team-chat/TeamFilesPanel.tsx` | 2 | 11px→`text-2xs` |
| `src/components/connections/InstancePausesPanel.tsx` | 1 | 10px→`text-3xs` |
| `src/components/contacts/ContactAnalyticsDashboard.tsx` | 1 | 11px→`text-2xs` |
| `src/components/contacts/ContactCompareDialog.tsx` | 1 | 11px→`text-2xs` |
| `src/components/contacts/ContactDialogs.tsx` | 1 | 24px→`text-2xl` |
| `src/components/contacts/ContactKpiCard.tsx` | 1 | 11px→`text-2xs` |
| `src/components/contacts/ContactMapView.tsx` | 1 | 11px→`text-2xs` |
| `src/components/dashboard/DailyBriefStrip.tsx` | 1 | 11px→`text-2xs` |
| `src/components/dashboard/KpiDictionaryDialog.tsx` | 1 | 10px→`text-3xs` |
| `src/components/dashboard/sla/SLOLatencyCard.tsx` | 1 | 11px→`text-2xs` |
| `src/components/inbox/chat/AutomationSuggestionsBar.tsx` | 1 | 11px→`text-2xs` |
| `src/components/inbox/chat/ChatInputArea.tsx` | 1 | 11px→`text-2xs` |
| `src/components/inbox/copilot/DecisionMakerBadge.tsx` | 1 | 10px→`text-3xs` |
| `src/components/inbox/copilot/MissingQuestions.tsx` | 1 | 10px→`text-3xs` |
| `src/components/inbox/copilot/StageIndicator.tsx` | 1 | 10px→`text-3xs` |
| `src/components/inbox/copilot/StakeholdersCard.tsx` | 1 | 10px→`text-3xs` |
| `src/components/inbox/tabs/AssistantAgendaCard.tsx` | 1 | 11px→`text-2xs` |
| `src/components/talkx/TalkXTemplateApprovalControl.tsx` | 1 | 11px→`text-2xs` |

## O que esta PR faz (e o que não faz)

**Faz:** regenera o budget a partir da `main` de hoje. O guard volta a ser o que
o projeto desenhou — um **ratchet**: a dívida pode ficar onde está, mas não pode
subir nem um caso. Provado por teste:

- com **um** `text-[11px]` novo no código → `FALHA comEquivalenteExato: 178 (teto 177)` → reprovado;
- com o arquivo removido → `OK 177 (teto 177)` → aprovado.

**Não faz:** não muda uma linha de UI. Não toca no piso de 9px (T90) nem troca
as 177 classes por `text-2xs`/`text-3xs`: essas trocas mudam o `line-height`
(10px passa de 15 para 13; 11px de 16,5 para 14), o que é decisão visual, não
conserto de gate. Também não mexe nas 40 acima de 16px, que precisam de
allowlist (`allowAbove16`) ou de escala nova — as duas são decisão do dono.

## Como pagar a dívida depois (por arquivo)

Os 177 iguais por tamanho são troca mecânica — mas com efeito de `line-height`,
então vão em PR de UI com conferência visual, arquivo por arquivo:

| Arquivo | Usos | Troca mecânica |
| --- | --- | --- |
| `src/components/contacts/ContactDetailPanel.tsx` | 17 | 11px→`text-2xs`, 12px→`text-xs`, 18px→`text-lg`, 24px→`text-2xl` |
| `src/components/inbox/copilot/RadarCards.tsx` | 17 | 10px→`text-3xs`, 11px→`text-2xs` |
| `src/components/inbox/copilot/RadarPanel.tsx` | 14 | 10px→`text-3xs`, 11px→`text-2xs`, 12px→`text-xs` |
| `src/components/inbox/copilot/CopilotPanel.tsx` | 12 | 10px→`text-3xs`, 11px→`text-2xs` |
| `src/components/inbox/copilot/LiveSuggestions.tsx` | 12 | 10px→`text-3xs`, 11px→`text-2xs` |
| `src/components/copilot/RadarLearningPanel.tsx` | 11 | 10px→`text-3xs`, 11px→`text-2xs` |
| `src/components/contacts/ContactResultsSummary.tsx` | 9 | 11px→`text-2xs` |
| `src/components/contacts/ContactToolbar.tsx` | 9 | 11px→`text-2xs` |
| `src/components/contacts/ContactsTable.tsx` | 8 | 11px→`text-2xs` |
| `src/components/dashboard/ScheduledReportsManager.tsx` | 8 | 11px→`text-2xs`, 12px→`text-xs` |
| `src/components/contacts/ContactListItem.tsx` | 7 | 11px→`text-2xs`, 20px→`text-xl` |
| `src/components/admin/SupervisorQueueBoard.tsx` | 6 | 10px→`text-3xs`, 11px→`text-2xs` |
| `src/components/inbox/copilot/InsightCard.tsx` | 5 | 10px→`text-3xs` |
| `src/components/contacts/ContactCard.tsx` | 4 | 11px→`text-2xs`, 24px→`text-2xl` |
| `src/components/contacts/ContactExploreRail.tsx` | 4 | 16px→`text-base`, 18px→`text-lg`, 24px→`text-2xl` |
| `src/components/security/ContactProtectionPolicyPanel.tsx` | 3 | 11px→`text-2xs` |
| `src/components/contacts/ContactTypeBadge.tsx` | 2 | 11px→`text-2xs` |
| `src/components/contacts/ContactTypeTabs.tsx` | 2 | 11px→`text-2xs` |
| `src/components/contacts/ContactViewSwitcher.tsx` | 2 | 11px→`text-2xs` |
| `src/components/contacts/ContactsTitleBar.tsx` | 2 | 11px→`text-2xs` |
| `src/components/contacts/FilterPresets.tsx` | 2 | 11px→`text-2xs` |
| `src/components/inbox/AgentReassignmentPanel.tsx` | 2 | 11px→`text-2xs` |
| `src/components/team-chat/TeamFilesPanel.tsx` | 2 | 11px→`text-2xs` |
| `src/components/connections/InstancePausesPanel.tsx` | 1 | 10px→`text-3xs` |
| `src/components/contacts/ContactAnalyticsDashboard.tsx` | 1 | 11px→`text-2xs` |
| `src/components/contacts/ContactCompareDialog.tsx` | 1 | 11px→`text-2xs` |
| `src/components/contacts/ContactDialogs.tsx` | 1 | 24px→`text-2xl` |
| `src/components/contacts/ContactKpiCard.tsx` | 1 | 11px→`text-2xs` |
| `src/components/contacts/ContactMapView.tsx` | 1 | 11px→`text-2xs` |
| `src/components/dashboard/DailyBriefStrip.tsx` | 1 | 11px→`text-2xs` |
| `src/components/dashboard/KpiDictionaryDialog.tsx` | 1 | 10px→`text-3xs` |
| `src/components/dashboard/sla/SLOLatencyCard.tsx` | 1 | 11px→`text-2xs` |
| `src/components/inbox/chat/AutomationSuggestionsBar.tsx` | 1 | 11px→`text-2xs` |
| `src/components/inbox/chat/ChatInputArea.tsx` | 1 | 11px→`text-2xs` |
| `src/components/inbox/copilot/DecisionMakerBadge.tsx` | 1 | 10px→`text-3xs` |
| `src/components/inbox/copilot/MissingQuestions.tsx` | 1 | 10px→`text-3xs` |
| `src/components/inbox/copilot/StageIndicator.tsx` | 1 | 10px→`text-3xs` |
| `src/components/inbox/copilot/StakeholdersCard.tsx` | 1 | 10px→`text-3xs` |
| `src/components/inbox/tabs/AssistantAgendaCard.tsx` | 1 | 11px→`text-2xs` |
| `src/components/talkx/TalkXTemplateApprovalControl.tsx` | 1 | 11px→`text-2xs` |

Os 40 acima de 16px, agrupados:

| Arquivo | Usos acima de 16px |
| --- | --- |
| `src/components/contacts/ContactDetailPanel.tsx` | 5 |
| `src/components/contacts/ContactEmptyState.tsx` | 5 |
| `src/components/contacts/ContactAnalyticsDashboard.tsx` | 3 |
| `src/components/contacts/ContactBaseSeriesPanel.tsx` | 3 |
| `src/components/contacts/ContactCard.tsx` | 3 |
| `src/components/contacts/ContactDialogs.tsx` | 3 |
| `src/components/contacts/ContactKpiCard.tsx` | 3 |
| `src/components/contacts/ContactListItem.tsx` | 3 |
| `src/components/contacts/ContactMapView.tsx` | 3 |
| `src/components/contacts/ContactExploreRail.tsx` | 2 |
| `src/components/contacts/ContactKanbanView.tsx` | 2 |
| `src/components/contacts/ContactCompareDialog.tsx` | 1 |
| `src/components/contacts/ContactMergeDialog.tsx` | 1 |
| `src/components/contacts/ContactPortrait.tsx` | 1 |
| `src/components/contacts/ContactsTitleBar.tsx` | 1 |
| `src/pages/NotFound.tsx` | 1 |

Mais três pontuais: `src/components/catalog/catalogShared.tsx:140` e
`src/lib/talkxReportPdf.ts:78` usam `fontSize` inline de 10px;
`src/components/email/EmailFullViewDialog.tsx:33` usa `font-family` literal
`system-ui,sans-serif`.

## Verificação

- `node scripts/qa/medir-tipografia.cjs --check` → **aprovado** (teto = realidade em todas as 8 medidas).
- Prova de que o ratchet ainda morde: ver acima.
- `node --test scripts/qa/medir-tipografia.unit.mjs` → 3/3.
