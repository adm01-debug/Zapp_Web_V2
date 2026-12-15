# Impacto da flag `crm.integration` (SB-93 · etapa 93)

Levantado em 01/12/2026 sobre `main` @ `c3a6f1d4`. As citações `arquivo:linha` valem para esse SHA;
nenhum guard de CI confere este arquivo, então refaça o grep antes de usar a lista numa decisão.

Aceite da etapa 93 (`docs/design/PLANO_SIDEBAR_CONTATO_3_SECOES_100_ETAPAS_2026-10-02.md:332`):
lista do que acorda com `crm.integration = true` **e** nenhum item com erro conhecido aberto. A lista
está abaixo. A segunda metade **não está cumprida**; veja "Erros conhecidos abertos".

## Estado real hoje

- Produção (`tnnnlkbymytvtqngbbqh`, leitura em 01/12/2026):
  `select key, enabled, updated_at from feature_flags where key = 'crm.integration'` →
  `enabled = true`, `updated_at = 2026-10-13 13:15:54+00`.
- Build: `.env.production:15` tem `VITE_CRM_INTEGRATION_ENABLED=true`.
- Conclusão: a flag **já está ligada** em produção desde 13/10. Este mapa descreve o que já está aceso
  e o que se apaga ao desligá-la (rollback da etapa 96), não um efeito futuro.

## O gate

`src/hooks/system/useCRMIntegrationEnabled.ts:5-8` devolve `isExternalConfigured && useFeatureFlag('crm.integration', false)`.

- `isExternalConfigured` (`src/integrations/supabase/externalClient.ts:12`) só é `true` quando o build tem
  `VITE_CRM_INTEGRATION_ENABLED === 'true'`.
- A flag de runtime tem default `false`: se a leitura de `feature_flags` falhar, o gate fecha.
- Toda chamada ao CRM sai pela edge autenticada `crm-integration` (`src/lib/crmIntegration.ts:16-41`,
  `supabase.functions.invoke('crm-integration')`). Nenhuma chave do Singu vai ao navegador.
- Na edge, a flag só é conferida de novo nas ações de e-mail (`supabase/functions/crm-integration/index.ts:555-557`,
  usada em `:650` e `:754`). As demais ações (`contactLookup`, `contactLookupBatch`, `rpc`, `select`,
  `companyNames`, `roleNames`, `enqueueSync`, `mutate`) **não** releem a flag: com ela desligada, um bundle
  antigo ou uma chamada forjada com JWT válido ainda chega ao CRM. Rate limit da edge: 120/min por IP antes
  da auth e 60/min por usuário+IP depois (`index.ts:441-447`).

## Hooks que disparam chamadas (o que acorda)

| Hook (gate) | Ação na edge | Cache / retry | Quem usa | Estado com CRM fora |
|---|---|---|---|---|
| `src/hooks/crm/useContactSidebar.ts:15-22` | `contactLookup` `lookup:'sidebar'` (RPC `get_contact_sidebar_by_phone` no Singu) | 10 min / 1 | `ContactDetailPanel.tsx:300`, `sidebar/ContactSidebarSections.tsx:30` | `status` `disabled` (flag), `error` (falha), `not_found` (`:28-32`) |
| `src/hooks/crm/useExternalContact360.ts:15-22` | `contactLookup` `lookup:'360'` | 10 min / 1 | `ContactHeaderSection.tsx:85` | query some; header sem dados do CRM |
| `src/hooks/crm/useExternalContact360Batch.ts:33-46` | `contactLookupBatch` (até 100 ids, `contact_phones` + RPC `get_companies_by_phones_batch`) | 10 min | `ContactsView.tsx:113`, `TalkXContactSelector.tsx:84` | `isConfigured=false`; badge/coluna não aparecem |
| `src/hooks/crm/useContactIntelligence.ts:92-108` | `contactLookup` `lookup:'intelligence'` | 15 min / 1 | `ContactIntelligencePanel.tsx:181`, `AIInsightsWidget.tsx:70` | "Integração com o CRM desligada." (`ContactIntelligencePanel.tsx:254-258`, `AIInsightsWidget.tsx:103`) |
| `src/hooks/crm/useExternalEmpresas.ts:15-20` | `companyNames` | 30 min | `ContactForm.tsx:89` | lista vazia; o campo segue livre |
| `src/hooks/crm/useExternalCargos.ts:15-20` | `roleNames` | 30 min | `ContactForm.tsx:88` | lista vazia; o campo segue livre |
| `src/hooks/crm/useEmailContactContext.ts:18-51` | `emailContactContext` (leitura) e `linkEmailContactCompany` (**escreve** vínculo) | 5 min / 1 | `EmailContactPanel.tsx:73` | query desligada; com a flag do banco `false` a edge devolve 503 |
| `src/hooks/crm/useAdvancedContactSearch.ts:26-62` | `rpc` `search_contacts_advanced` | 2 min | `AdvancedCRMSearch.tsx:29` | `isConfigured=false`; o botão "Buscar no CRM" some (`ContactsView.tsx:355`) |
| `src/hooks/integrations/useExternalDB.ts:32-66` (`useExternalSelect`/`useExternalRPC`; `useExternalTableBrowser` `:71` usa o mesmo `select`) | `select` / `rpc` | 5 / 10 min (browser: 2 min) | `AdminCRMDashboard.tsx:166-323`, `CRM360StatsCards.tsx:30`, `crm360/DataExplorerTable.tsx` | query desligada |
| `src/hooks/integrations/useExternalDB.ts:138-158` (`useExternalMutation`, **sem** gate próprio) | `mutate` (**escreve** no Singu; a edge exige admin/supervisor) | mutação manual | `crm360/CompanyFormDialog.tsx`, `crm360/ContactFormDialog.tsx` | só alcançável dentro do CRM360 Explorer, que já está atrás do gate |
| `AdminCRMDashboard.tsx:49-53` (`IntegrationHealth`, dentro do painel já gated) | `health` (alcance do Singu + fila `crm_sync_outbox`) | React Query padrão | admin | painel inteiro trocado pela mensagem de desligado |
| `src/hooks/integrations/useSyncToCRM.ts:43-51` | `enqueueSync` (**escreve**: `crm_sync_outbox` local e interação no Singu) | mutação manual | `CRMSyncButton` em `CRMAutoSync.tsx:50`, `ContactActionButtons.tsx:32` | botão desabilitado com "CRM não configurado" (`CRMAutoSync.tsx:55-75`) |
| `src/hooks/contacts/useContactSource.ts:19-22` | nenhuma (só rótulo) | — | `ContactsTitleBar.tsx` | rótulo "Zapp CRM" em vez de "Singu CRM" |

## Telas que mudam ao ligar

| Componente | O que aparece com a flag | Quem vê | Com a flag desligada |
|---|---|---|---|
| `src/components/talkx/TalkXContactSelector.tsx:79,194` | `TalkXCRMBadge` por contato | quem abre o seletor do Talk X | sem badge |
| `src/components/contacts/ContactsView.tsx:48,203,270,354-359` | coluna/selo Singu, origem "Singu", botão e diálogo "Buscar no CRM" | quem acessa Contatos | só dados do Zapp |
| `src/components/inbox/contact-details/ContactHeaderSection.tsx:78,85` | dados 360 no header do contato | atendente na inbox | header só com dados locais |
| `src/components/inbox/contact-details/ContactIntelligencePanel.tsx:252` e `AIInsightsWidget.tsx:101` | briefing, melhor horário, churn | atendente na inbox | "Integração com o CRM desligada." |
| `src/components/inbox/search/GlobalSearchFilters.tsx:31,56` | filtro "CRM" na busca global | todos | filtro some |
| `src/components/inbox/useGlobalSearchData.ts:94,302` | resultados do CRM (`rpc search_contacts_advanced`, 8 por página, termo com 3+ caracteres) | **só supervisor** | sem resultados do CRM |
| `src/components/crm360/CRM360ExplorerView.tsx:23,76` | explorador CRM 360° | **só supervisor** (`:64`) | "CRM Externo Não Configurado" |
| `src/components/admin/AdminCRMDashboard.tsx:368-370` | painel admin do CRM (5 consultas `select`) | admin | "CRM externo não configurado." |

Observação: `AdminCRMDashboard.tsx:28-35` lê `meta.unavailable`, mas a edge `crm-integration` hoje não
emite esse campo (grep sem ocorrência em `index.ts`). Com o Singu fora, essas consultas caem em `isError`
e não no estado "indisponível".

## Leitura x escrita

- **Escrevem**: `enqueueSync` (`useSyncToCRM`, só por clique no botão de sincronizar, exige conversa
  encerrada: `index.ts:964-1000`), `linkEmailContactCompany` (`useEmailContactContext`, por ação do
  usuário) e `mutate` (`useExternalMutation`, formulários do CRM360; a edge exige admin/supervisor em
  `index.ts:952-963`).
- **Só leem**: todo o resto.
- Carga ao abrir uma conversa: até 3 chamadas à edge (`sidebar`, `360`, `intelligence`). Cada uma tem cache
  de 10 a 15 min por contato.

## Erros conhecidos abertos

| Item | Estado | Por que bloqueia |
|---|---|---|
| [SB-91](../../../pendencias/ligar-crm-integration-e-verificar-com-contatos-r-sb91.md) | BLOQUEADO | Falta a verificação com 5 contatos reais e a confirmação da RPC `get_contact_sidebar_by_phone` no Singu (etapas 91 e 95) |
| [SB-92](../../../pendencias/deploy-smoke-da-edge-sb92.md) | PARCIAL | Smoke autenticado da edge em produção não registrado (etapa 92) |
| Re-checagem da flag na edge | aberto (este documento) | Só as ações de e-mail releem `crm.integration`; desligar a flag não corta as demais leituras nem o `enqueueSync` na edge |

Conclusão: o critério "nenhum item com erro conhecido aberto" **não** está cumprido. Como a flag já está
ligada, o passo seguinte não é a etapa 94, e sim fechar SB-91/SB-92 com evidência e decidir se a edge deve
reler a flag em todas as ações.
