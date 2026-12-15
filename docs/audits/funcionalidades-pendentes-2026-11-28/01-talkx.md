# Talk X — revalidação 28/11/2026
Fontes lidas: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` §2–§3.18 e §3.21 (163 pendências X + 17 telas + 8 cartões TL sem X); `docs/talkx/v4/etapas.json` (200 etapas X001–X200); `docs/talkx/v4/STATUS.md` (placar 2/200, 217/1.135 elementos); `docs/talkx/v4/DECISOES.md` (N36/N40); `docs/pendencias/*-x[0-9]*.md` (125 arquivos — só X076 mudou de estado desde 11/10); `docs/plans/TERCEIRA_LEVA_CARTOES_2026-10-08.tsv` (131 cartões Talk X: 43 não impl., 81 parciais, 7 não verif. — os que têm X correspondente estão avaliados pela etapa X; os 8 sem X estão abaixo); lista de commits desde 11/10 (88 assuntos Talk X); snapshot do banco ao vivo `docs/contexto/supabase/` (coleta `2026-11-25T10:53Z`: funções, tabelas, colunas, ledger, linhas); código em `src/components/talkx/`, `src/hooks/integrations/useTalkX*`, `supabase/functions/talkx-*`, `supabase/migrations/*talkx*`, `e2e/`.

> Método: "vivo" = função/tabela presente no snapshot do banco de 25/11. Migrations de 26–27/11 (`20261126213000`, `20261126213001`, `20261127001500`, `20261127150000`, `20261127160000`) são posteriores ao snapshot: aplicação NÃO VERIFICADA. As etapas concluídas em 11/10 (37) não foram revalidadas; nenhuma mostrou sinal de regressão.

## Placar
| Plano/fonte | Itens | Concluído | Parcial | Não impl. | Bloqueado | Não verif. | Cancelado |
|---|---:|---:|---:|---:|---:|---:|---:|
| Talk X V4 (X001–X200) | 200 | 77 | 97 | 19 | 7 | 0 | 0 |
| 3ª leva — cartões Talk X sem X correspondente | 8 | 1 | 2 | 0 | 3 | 2 | 0 |
| 17 telas do mock (componente real) | 17 | 0 | 16 | 1 | 0 | 0 | 0 |
| **Total** | 225 | 78 | 115 | 20 | 10 | 2 | 0 |

Comparação com 11/10 (Talk X V4): concluídas 37 → 77 (+40); parciais 114 → 97; não iniciadas 42 → 19; bloqueadas 7 → 7. O placar oficial `docs/talkx/v4/STATUS.md` continua dizendo 2/200 (ver X002).

> Nota 09/12/2026: as linhas marcadas "conferido 09/12" foram reconferidas contra a `main`; o placar acima não foi recalculado.

## Pendências (não implementadas ou parciais, bloqueadas, não verificáveis)

### Talk X V4 — Fase 0 · Régua e governança
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| X002 | Placar automático do V4 | PARCIAL | DIVERGENTE | `scripts/talkx/v4-status.mjs:8-22` só conta `DONE_VERIFIED` de `P046.json`; `docs/talkx/v4/STATUS.md` segue "2 de 200" (CI `--check` entrou em #2509, mas a fonte é a mesma) | Trocar a fonte do placar (ou reauditar P046): hoje 77 etapas têm prova no código e o placar mostra 2 | P2 |
| X003 | Base de demonstração das 17 telas | PARCIAL | PARCIAL | 15 fixtures com dados em `e2e/fixtures/talkx-demo/`; `14-relatorio-campanha-concluida.json` e `15-importacao-vinculacao-crm360.json` só com `aplicavel:false` (213/209 bytes) — a 14 diz que o relatório não existe, mas `report/TalkXCampaignReport.tsx` existe e é roteado | Popular fixture 14 (tela já existe) e 15 (quando a tela existir) | P2 |
| X004 | Régua visual (print ao lado do mock) | PARCIAL | PARCIAL | `e2e/talkx-visual.spec.ts:145` pula tela sem fixture; nenhuma captura de referência versionada (`find e2e -path "*talkx*" -name "*.png"` = 0) | Cobrir 17/17 e guardar baseline comparável | P2 |
### Talk X V4 — Fase 2 · Motor seguro
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| X023 | Prova de paridade de deploy das 5 edges | PARCIAL | PARCIAL | Nova evidência `docs/talkx/recovery/evidence/X023/preflight-2026-11-08.json`: `verificado.remoto=false`, `secrets=false`, `verde=false` | Rodar `scripts/edge-deploy/talkx-preflight.mjs` com acesso remoto + secrets e registrar verde | P1 |
### Talk X V4 — Fase 3 · Integridade e ensaio real
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| X035 | Ensaio real com ≥ 50 números da equipe e queda provocada | BLOQUEADO | BLOQUEADO | Sem evidência nova em `docs/talkx/recovery/evidence/` (só pasta X023) | Dono/equipe: lista de ≥ 50 números e janela para o ensaio | P0 |
### Talk X V4 — Fase 4 · Dados comerciais e CRM
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| X036 | Vínculo em lote ZAPP↔CRM 360 com trilha | PARCIAL | PARCIAL | Vínculo segue 1 a 1 (`src/components/inbox/CRMAutoSync.tsx` → `crm_contact_links`); nenhum job em lote em `supabase/functions/` | Job em lote por telefone, tabela de divergências, métricas | P1 |
| X037 | Projeção `talkx_contact_attributes` com RLS | PARCIAL | NÃO IMPLEMENTADO | Tabela existe no banco com RLS + 1 policy (`docs/contexto/supabase/tables/public/talkx_contact_attributes.md:6,31`), mas 0 linhas (`docs/contexto/supabase/stats.md`) e `talkx_refresh_local_attributes` (migration `20261011003016`) não existe no banco | Aplicar de fato a função de carga (ledger registra a migration com 0 statements) e popular | P1 |
| X038 | Atualizar projeção pelo CRM 360 em lotes | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Nenhuma edge/RPC de carga; `talkx_data_jobs` com 0 linhas; card `tracking/TalkXDataJobsCard.tsx` (montado em `TalkXSettings.tsx`) só mostra estado | Edge/cron de lote CRM 360 → projeção, com limite e métricas | P1 |
| X039 | Negócios ganhos do Bitrix24 → `contact_purchases` | BLOQUEADO | BLOQUEADO | `docs/talkx/v4/DECISOES.md:87` (N36): falta o dono informar funil e confirmar webhook; tabela `contact_purchases` nem existe no banco (0 ocorrências em `docs/contexto/supabase/tables.md`) | Dono: nome do funil de vendas Bitrix24 | P1 |
| X040 | RFM calculado localmente | PARCIAL | PARCIAL | Migration `20261009032406_talkx_v4_x040_rfm_local_purchases.sql` está no repo e aplica verde no replay, mas **nunca foi promovida a produção**: conferido no OpenAPI do projeto real em 04/12, `contact_purchases` e `talkx_recompute_purchase_metrics` NÃO existem (`/rest/v1/` → 404); filtro RFM com `field: null` (`TalkXAudienceFilters.tsx:56`) | Promover a migration a produção (regra 8, aguarda o dono) e ligar o filtro | P2 |
| X041 | Negócio ganho vira conversão; receita e ROI | PARCIAL | PARCIAL | Receita/ROI ligados (`analytics/TalkXCampaignRevenueCard.tsx` em `TalkXAnalytics.tsx`, RPC `talkx_campaign_revenue` viva, #3404); `talkx_attribute_purchases` ausente no banco e `talkx_conversions` 0 linhas | Atribuição de negócio ganho (depende de X039) | P1 |
### Talk X V4 — Fase 5 · Kit, estados, modais, navegação
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| X048 | Estados WhatsApp desconectado / CRM indisponível / sem permissão | PARCIAL | PARCIAL | WhatsApp ligado (`TalkXView.tsx:706`), sem permissão ligado (`pages/ViewRouter.tsx:147`), painel de serviços (#3201); `TalkXCrmUnavailableState` (`kit/states.tsx:164`) só aparece na prancha `__dev__/TalkXKit.tsx` e em `kit/ServiceStatusSheet.tsx` | Mostrar CRM indisponível nas telas que leem CRM (wizard origem CRM, segmentos) | P2 |
| X049 | Modal único do kit com presets | PARCIAL | PARCIAL | Presets em uso (`kit/dialogPresets.ts` usado por Templates, Editor, Supressão), mas 8 arquivos ainda importam `ui/dialog` direto (`TalkXCampaignScheduled.tsx`, `useTalkXLifecycle.tsx`, `tracking/TalkXLimitsDialog.tsx`, `tracking/TalkXRecipientRowActions.tsx`, `TalkXCampaignWizard.tsx`, …) | Migrar os diálogos restantes para `TalkXDialogShell` | P3 |
| X050 | Trocar diálogos soltos e `window.confirm` | PARCIAL | PARCIAL | `window.confirm` zerado em `src/components/talkx`; Supressão e TemplateEditor migrados (#2553, #2810); `tracking/TalkXLimitsDialog.tsx` segue em `ui/dialog` | Migrar o modal de limites | P3 |
| X053 | Cabeçalho com trilha e indicador | PARCIAL | PARCIAL | Indicador (`TalkXView.tsx:632`) e botão "Ajuda" com rótulo (`TalkXView.tsx:651`) ok; trilha `<ModuleBreadcrumb>` só no monitor (`TalkXView.tsx:562`) e wizard | Trilha nas abas Visão geral/Segmentos/Templates/Supressão/Analytics | P3 |
| X056 | Cidade/UF/origem preenchidas em `contacts` | PARCIAL | PARCIAL | Commit #2856 marcado "X056/X057" só mexeu em `__dev__/TalkXKit.tsx`; nenhuma migration de backfill; projeção com 0 linhas | Backfill + cobertura por atributo | P1 |
### Talk X V4 — Fase 6 · Capacidades novas do motor
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| X057 | Vários segmentos por campanha | PARCIAL | PARCIAL | Wizard deixa marcar vários (`TalkXCampaignWizard.tsx:462-465`) e conta a união, mas grava só o primeiro: `useCampaignEditor.ts:973` (`segmentIds[0]`); `talkx_campaigns` não tem `segment_ids` e `talkx_campaign_segments` tem 0 linhas | Persistir a lista (RPC de rascunho + `talkx_campaign_segments`) e gravar segmento por destinatário | P1 |
| X060 | Dias da semana e "não perturbe" | PARCIAL | PARCIAL | Motor aplica (`supabase/functions/talkx-send/index.ts:939`, colunas `send_weekdays`/`respect_dnd` vivas); nenhuma tela deixa escolher (`tracking/talkxCampaignRules.ts:9` "ainda não") | Campos no passo Entrega/tela 10 | P2 |
| X061 | Bucket privado `talkx-media` | CONCLUÍDO (04/12) | NÃO IMPLEMENTADO | Migration `20261204090000_x061_bucket_talkx_media.sql` cria o bucket PRIVADO (`public = false`) com policies de select/insert/update/delete por dono da pasta (`<profile_id>/…`, resolvido por `talkx_current_profile_id()` = `profiles.id` do `auth.uid()`); o front já usava o bucket (`useTalkXMediaUpload.ts:25`) e o envio já o assina (`process-recipient.ts:49`) | — | P1 |
| X062 | Assinar mídia do bucket no envio | CONCLUÍDO (04/12) | PARCIAL | `TALKX_MEDIA_BUCKETS = ["whatsapp-media", "audio-messages", "talkx-media"]` (`process-recipient.ts:49`) e `mediaFileNameFromReference` (linha 121) já assinam e mandam o nome do arquivo; teste `X062 resolveTalkxMediaUrl` em `index.test.ts:1301` | — | P1 |
| X063 | Modelo de mensagem interativa | PARCIAL | NÃO IMPLEMENTADO | Coluna `interactive` viva em `talkx_templates`; `talkx_campaigns` não tem; `TalkXInteractiveEditor.tsx` sem nenhum import | Coluna na campanha + montar o editor | P2 |
| X064 | Envio interativo com fallback | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | `talkx-send/index.ts`: grep `interactive|buttons|poll` = 0 | Envio com botões/lista e fallback texto | P2 |
| X066 | Aprovação interna de template | PARCIAL (avançou; conferido 09/12) | PARCIAL | `talkx_campaign_launch_checks` confere `template_approved` (`supabase/migrations/20261010042500_talkx_campaign_launch_checks.sql:93-100`) e agora tem consumidor (RPC presente no banco oficial, `pg_proc` em 09/12): `useTalkXLaunchChecks` (`src/hooks/integrations/useTalkXLaunchChecks.ts`) chamado em `TalkXWizardDelivery.tsx:428`, que desabilita o lançamento se houver `block` (`:433`). Nenhuma edge/RPC de envio chama a checagem (grep em `supabase/functions/` = 0): o bloqueio vale só na tela. Não existe fluxo de aprovar template | Aplicar a checagem também no servidor ao lançar; fluxo de aprovação interna | P2 |
| X068 | Previsões no servidor (ETA, risco, sobreposição) | PARCIAL | NÃO IMPLEMENTADO | `talkx_monitor_panel` vivo devolve `forecast`/`estimated_end`, mas o front não chama; sobreposição/risco inexistentes | RPC de sobreposição/risco e consumo no front | P2 |
| X069 | Escala, realtime, eco no Chat, auditoria | PARCIAL | PARCIAL | `talkx-send/index.ts`: nenhum insert em `messages` (eco no Chat ausente) | Eco no histórico da conversa + medição de escala | P2 |
| X075 | Benchmarks e insights no servidor | PARCIAL | PARCIAL | `talkx_benchmarks` vivo e chamado; **RPC `talkx_insights` ausente no banco** (migration `20261011003014` aplica verde no replay, nunca promovida); insights calculados no cliente (`hooks/integrations/useTalkXInsights.ts:228-310`) | Promover a migration e trocar a fonte | P2 |
### Talk X V4 — Fase 7 · Visão geral
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| X078 | Listagem paginada no servidor | PARCIAL | PARCIAL | `hooks/integrations/useTalkXCampaignList.ts` existe e não tem nenhum consumidor | Ligar o hook na Visão geral | P2 |
| X081 | Filtros, grade e massa | PARCIAL | PARCIAL | Massa entregue (`TalkXOverview.tsx:244-251`, #3175); filtros no cliente (lista paginada X078 não ligada) | Filtros no servidor | P3 |
### Talk X V4 — Fase 8 · Templates
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| X084 | RPC `save_talkx_template` (versão, nota, restauração) | PARCIAL | PARCIAL | `save_talkx_template` vivo, sem consumidor; front salva por `update_talkx_template_with_snapshot` (`hooks/integrations/useTalkXTemplates.ts:163-165`), sem nota | Ligar a RPC nova (nota/restauração) | P2 |
| X085 | Variantes em conjunto, arquivar, duplicar, guarda, importação | PARCIAL | PARCIAL | Arquivar/duplicar/excluir na tela (#3426, `useTalkXTemplates.ts:186-211`) dependem da migration `20261126213000`, que não estava no ledger do snapshot de 25/11; variantes gravadas direto na tabela (`useTalkXTemplates.ts:270-273`), não por `save_talkx_template_variants` | Confirmar a migration aplicada; usar a RPC de variantes | P2 |
| X087 | Editor único de mensagem | PARCIAL | PARCIAL | `TalkXMessageEditor.tsx` usado por wizard e template; catálogo de variáveis do mock incompleto (sem evidência nova) | Catálogo completo de variáveis | P3 |
| X088 | Prévia fiel ao WhatsApp | PARCIAL | PARCIAL | `TalkXMessagePreview.tsx` usado em editor e wizard; sem interativo (editor interativo órfão) | Interativo e tela cheia | P3 |
| X089 | Galeria do mock 04 | PARCIAL | PARCIAL | Sem evidência nova desde 11/10 | Estados/filtros restantes | P3 |
| X090 | Ações unificadas + aprovação | PARCIAL | PARCIAL | Menu com arquivar/duplicar/excluir/testar (#3426, `TalkXTemplates.tsx:635,688`); aprovação ausente (ver X066) | Fluxo de aprovação | P2 |
| X095 | Envio de arquivo no lugar da URL | PARCIAL | PARCIAL | `TalkXMediaDropzone.tsx` sem nenhum import (órfão) | Montar após o bucket X061 | P1 |
| X096 | Botões/enquete no template | PARCIAL | PARCIAL | `TalkXInteractiveEditor.tsx` sem nenhum import (órfão); comentário `:26` ainda diz que a coluna não existe (já existe) | Montar no editor de template | P2 |
| X097 | Aba Variações A/B | PARCIAL | PARCIAL | Sub-aba existe (`TalkXTemplateEditor.tsx:420`); resultado/vencedora só na campanha (`tracking/TalkXAbTestResults.tsx`) | Resultado por variante no template | P3 |
| X098 | Nota da versão, atalhos, histórico | PARCIAL | PARCIAL | Histórico existe (`TalkXTemplateEditor.tsx:444`); nota da versão depende de X084 | Nota + atalho de salvar | P3 |
### Talk X V4 — Fase 9 · Segmentos
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| X100 | Compilador de regras v2 no servidor | PARCIAL | PARCIAL | `talkx_compile_segment_rules` vivo, mas nenhuma função do banco nem o front o chama (grep em `docs/contexto/supabase/functions/public/` = só ele mesmo) | Ligar em `talkx_audience_query`/front | P1 |
| X101 | Ciclo de vida do segmento (rascunho, versões, tags) | PARCIAL | PARCIAL | Colunas `draft_rules`/`published_at` e tabela `talkx_segment_versions` vivas (0 linhas); front não lê nem grava (grep `draft_rules|talkx_segment_versions` em `src/` = 0); tags ok (`segments/SegmentTagsBlock.tsx`) | Usar rascunho/versões no construtor | P2 |
| X102 | Saúde do segmento | PARCIAL | NÃO IMPLEMENTADO | Migration `20261011003010_talkx_segment_health.sql` existe, ledger registra com 0 statements e a função não existe no banco | Aplicar de fato + tela | P3 |
| X103 | RPC da biblioteca + histórico diário | PARCIAL | PARCIAL | `talkx_segment_library_stats` ligado (`TalkXSegments.tsx:448`); `talkx_segment_library_history` 0 linhas; cron NÃO VERIFICÁVEL (`cron.md` vazio no snapshot) | Cron diário populando o histórico | P3 |
| X104 | Modelo v2 no front | PARCIAL | PARCIAL | Sem evidência nova; front segue em `talkx_resolve_audience` | Migrar para v2 (depende X100) | P2 |
| X105 | Grupos E/OU como no mock | PARCIAL | PARCIAL | Sem evidência nova | Visual do mock | P3 |
| X106 | Campos de valor por tipo | PARCIAL | PARCIAL | `segments/RuleValueInput.tsx` existe e é usado; tipos do mock não conferidos | Controles faltantes | P3 |
| X107 | Catálogo "Filtros disponíveis" | PARCIAL | PARCIAL | Rótulo "Filtros disponíveis" ausente em `segments/` e `TalkXSegments.tsx` | Catálogo completo | P2 |
| X108 | Resumo do segmento com números do servidor | PARCIAL | PARCIAL | `segments/TalkXSegmentBuilder.tsx:368`; sem evidência nova | Fonte servidor | P3 |
| X109 | Sub-abas "Prévia e Contatos" e "Sobreposição" | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | grep "Prévia e Contatos|Sobreposição" = 0 | Tudo | P2 |
| X110 | Salvar × Publicar, autosave, versões | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | `TalkXSegmentBuilder.tsx:199`: "Publicar segmento" e "Salvar" chamam o mesmo `handleSave`; sem autosave | Rascunho separado + autosave + versões | P2 |
| X111 | Tela 03 com rota e breadcrumb | PARCIAL | PARCIAL | Abas superiores existem mas 4 de 5 desabilitadas (`TalkXSegments.tsx:402-405`); sem breadcrumb | Breadcrumb + abas | P3 |
| X112 | Lista lateral "Meus segmentos" | PARCIAL | PARCIAL | `segments/SegmentSideList.tsx` montado; abas/filtro não conferidos | Abas, busca, filtro | P3 |
| X113 | Abas Regras Avançadas, Audiências, Modelos | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Botões `disabled` em `TalkXSegments.tsx:402-404` | Conteúdo real | P3 |
| X115 | Colunas e ações de linha da biblioteca | PARCIAL | PARCIAL | Sem evidência nova | Critérios legíveis, uso, desempenho | P3 |
| X116 | Painel "Detalhes do segmento" | PARCIAL | PARCIAL | Painel (`TalkXSegments.tsx:781`) + tags (#3407, `:828`); composição/origem não conferidas | Composição e origem | P3 |
| X117 | Insights com IA nos segmentos | PARCIAL | NÃO IMPLEMENTADO | Kind `segment_suggestion` ligado no construtor (`TalkXSegmentBuilder.tsx:98`, #3339); aba "Insights com IA" desabilitada (`TalkXSegments.tsx:405`) | Aba real + botão que aplica | P3 |
### Talk X V4 — Fase 10 · Criar, revisar e agendar
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| X119 | Rascunho com segmentos, mídia, botões, dias | PARCIAL | PARCIAL | `save_talkx_campaign_draft` vivo aceita `send_weekdays`/`respect_dnd`/`media_url`, não aceita `segment_ids`/interativo/recorrência (`docs/contexto/supabase/functions/public/save_talkx_campaign_draft__*.sql`) | Campos restantes | P1 |
| X120 | Checagens de lançamento no servidor | PARCIAL (avançou; conferido 09/12) | NÃO IMPLEMENTADO | O passo Revisão chama a RPC via `useTalkXLaunchChecks` (`TalkXWizardDelivery.tsx:23,428`) e bloqueia o botão com `block` (`:433`); `warn` é listado (`:429-432`). A RPC só cobre `connection_ready`, `audience_not_empty`, `message_present`, `template_approved` e `schedule_reachable`; o próprio cabeçalho da migration lista o restante como NÃO FEITO (`variables_resolved`, `suppression_applied`, `consent`, `daily_limit`, `connection_busy`, `20261010042500_talkx_campaign_launch_checks.sql:12-13`). Sem chamada no servidor ao lançar | Checagens restantes + chamar a RPC no lançamento (edge) | P1 |
| X121 | 3 confirmações gravadas + quem lançou | PARCIAL | PARCIAL | Colunas `launch_confirmations`/`launch_confirmed_by` e `confirm_talkx_campaign_launch` vivos; front não grava (grep `launch_confirmations` em `src/` = 0) | Gravar via RPC | P2 |
| X122 | Wizard no shell (teclado, saída com pendência) | PARCIAL | PARCIAL | Breadcrumb no wizard; correções de saída/autosave (#3073, #3087); stepper com teclado não conferido | Stepper teclado/rodapé fixo | P3 |
| X123 | Restaurar rascunho inteiro | PARCIAL | PARCIAL | Autosave não remonta mais (#3073); campos de X119 faltam | Depende de X119 | P2 |
| X124 | Passo 1: nome, objetivo com ícone, responsável | PARCIAL | PARCIAL | Coluna `responsible_id` viva; front não usa (grep `responsible_id` em `src/components/talkx` = 0) | Campo Responsável | P3 |
| X125 | Origem ZAPP / CRM 360 resolvida no servidor | PARCIAL | PARCIAL | Cartão "CRM 360°" `disabled` (`TalkXCampaignWizard.tsx:452`) | Resolver CRM 360 no servidor (depende X036–X038) | P1 |
| X126 | 7 filtros de audiência | PARCIAL | PARCIAL | Filtro RFM com `field: null` (`TalkXAudienceFilters.tsx:56`); projeção vazia | Projeção populada | P1 |
| X127 | Vários segmentos no wizard | PARCIAL | PARCIAL | Seleção múltipla e união ok; persiste só o 1º (`useCampaignEditor.ts:973`) | Ver X057 | P1 |
| X128 | Editor único no wizard (abas, 4096) | PARCIAL | PARCIAL | Sem evidência nova | Abas/variáveis do mock | P3 |
| X129 | Anexar mídia por upload | PARCIAL | NÃO IMPLEMENTADO | `TalkXMediaDropzone.tsx` + `useTalkXMediaUpload.ts` existem, sem import em tela | Montar no passo Mensagem (depende X061) | P1 |
| X130 | Botões na campanha | PARCIAL | NÃO IMPLEMENTADO | `TalkXInteractiveEditor.tsx` órfão; campanha sem coluna `interactive` | Coluna + editor + envio (X063/X064) | P2 |
| X132 | Prévia em moldura de celular com contato real | PARCIAL | PARCIAL | grep "Ver no celular" = 0 | Botão e contato de amostra | P3 |
| X133 | Passo Entrega completo | PARCIAL | PARCIAL | Dias/DND sem campo (ver X060) | Dias, DND, limites | P2 |
| X134 | Revisão com dados reais e "Editar" | PARCIAL | PARCIAL | Sem evidência nova | Checagens do servidor | P2 |
| X135 | "Tudo pronto" por checagens | PARCIAL | PARCIAL | Depende de X120 (RPC já consumida na Revisão, mas com cobertura parcial; ver X120) | Completar checagens | P2 |
| X136 | Modal "Confirmar disparo" com 3 confirmações | PARCIAL | PARCIAL | Ver X121 | Persistir as 3 | P2 |
| X137 | Tela 10: repetição, janela, throttle, supressão | PARCIAL | PARCIAL | Repetição entregue (`TalkXCampaignScheduled.tsx:193-200,381`); throttle (`max_per_minute`) não editável na tela | Throttle | P2 |
| X139 | Tela 10: cabeçalho, resumo, "pronta para envio" | PARCIAL | PARCIAL | Sem evidência nova | Resumo com dados reais | P2 |
### Talk X V4 — Fase 11 · Acompanhar campanha
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| X140 | RPC `talkx_monitor_panel` | PARCIAL | NÃO IMPLEMENTADO | RPC viva (série por minuto, forecast, `worker_state`); `tracking/talkxHealth.ts:4-5` ainda diz que ela não existe e deriva no cliente | Consumir a RPC | P1 |
| X141 | RPCs paginadas de destinatários e linha do tempo | PARCIAL | PARCIAL | `talkx_campaign_recipients_page` ligado (`tracking/TalkXRecipientsTable.tsx:72`); `talkx_campaign_timeline_page` (migration `20261011003004`) ausente no banco | Aplicar a RPC da linha do tempo | P1 |
| X144 | Hooks das RPCs com realtime/degradado | PARCIAL | PARCIAL | Monitor lê `talkx_recipients` direto (`TalkXLiveMonitor.tsx:106`) e agrega no cliente (`useTalkXMonitor.ts:33`) | Trocar por X140/X141 | P2 |
| X145 | Aba "Monitor" no módulo | PARCIAL | PARCIAL | Cabeçalho resgatado (#3312, `tracking/TalkXMonitorHeader.tsx`); `TALKX_TABS` não tem monitor (`talkxRoute.ts:23`) | Aba própria | P3 |
| X146 | KPIs ao vivo com comparativos | PARCIAL | PARCIAL | `tracking/TalkXLiveKpiRow.tsx` com dado do cliente; comparativo `vs_yesterday` só na RPC não consumida | Ligar X140 | P2 |
| X147 | Ritmo, previsto e término | PARCIAL | PARCIAL | Previsão só na RPC não consumida | Ligar X140 | P2 |
| X149 | Card "Fila por segmento" | PARCIAL | NÃO IMPLEMENTADO | Montado no relatório (`report/TalkXCampaignReport.tsx` → `TalkXSegmentProgressTable`, #3306), não no Monitor (tela 11) | Montar no Monitor | P2 |
| X150 | Tabela unificada de destinatários | PARCIAL | PARCIAL | `TalkXRecipientsTable` só na tela 12; Monitor tem tabela própria (`TalkXLiveMonitor.tsx:106,347`) | Unificar | P2 |
| X152 | Linha do tempo operacional do servidor | PARCIAL | PARCIAL | `TalkXOperationalTimeline` lê eventos no cliente (`useTalkXCampaignTimeline`); RPC ausente no banco | Ver X141 | P3 |
| X153 | Tela 12: cabeçalho, seletor, abas, anel, pico | PARCIAL | PARCIAL | Abas existem (`TalkXCampaignRunning.tsx:42-47`); "Pico de respostas" não conferido | Pico de respostas | P2 |
| X155 | Tela 12: abas Destinatários, Mensagens, Resultados, Logs | PARCIAL | PARCIAL | Logs ligados só no Analytics (`analytics/TalkXCampaignLogsCard.tsx`, #3405) | Conteúdo do servidor nas abas | P2 |
| X157 | Tela 13: 8 abas | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | `TalkXCampaignPaused.tsx` sem abas (só cabeçalho, alerta, KPIs, gráfico) | 8 abas | P2 |
| X158 | Tela 13: 4 KPIs, anel, "Segmentos da campanha" | PARCIAL | NÃO IMPLEMENTADO | `TalkXKeyMetricsCard` montado em `TalkXCampaignPaused.tsx`; anel e card de segmentos ausentes | Anel + segmentos | P2 |
| X159 | "Checklist para retomar" | PARCIAL | PARCIAL | `TalkXResumeChecklist` só na tela 12 quando a campanha selecionada está pausada (`TalkXCampaignRunning.tsx:921-924`); a rota manda pausada para `TalkXCampaignPaused`, que não tem o checklist | Levar o checklist para a tela 13 | P2 |
| X160 | Tela 13: linha do tempo, resumo de enviados, métricas | PARCIAL | NÃO IMPLEMENTADO | `TalkXSentSummaryChart` + `TalkXKeyMetricsCard` montados; linha do tempo ausente | Linha do tempo | P2 |
### Talk X V4 — Fase 12 · Relatório
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| X161 | Reescrever `talkx_campaign_report` | PARCIAL | PARCIAL | Função viva devolve `kpis`, `hourly_series`, `by_status`, `by_variant` (`docs/contexto/supabase/functions/public/talkx_campaign_report__*.sql`); sem comparativo/período/funil | Comparativo, período, funil | P1 |
| X162 | Detalhamentos do relatório e listas paginadas | PARCIAL | PARCIAL | `talkx_campaign_queue_by_segment` ligado (`report/TalkXCampaignReport.tsx:123`); `talkx_campaign_heatmap` vivo sem consumidor | Calor/links/insights do servidor | P1 |
| X163 | Tela 14: rota, cabeçalho, período, abas, 6 KPIs | PARCIAL | NÃO IMPLEMENTADO | Tela existe e é roteada para `completed` (`talkxRoute.ts:199-200`, `TalkXView.tsx:480`); sem seletor de período nem abas; `cancelled` ainda abre o monitor | Período + abas | P1 |
| X165 | "Resumo da campanha" e "Insights" com ações | PARCIAL | NÃO IMPLEMENTADO | Resumo (`report/TalkXCampaignReport.tsx:325`) e Insights heurísticos presentes; ações não conferidas | Ações nos insights | P2 |
| X166 | Abas Segmentos, Links, Audiência, Conversões | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Relatório sem abas | Tudo | P2 |
| X167 | Abas Mensagens, Respostas, Logs paginadas | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Relatório sem abas | Tudo | P2 |
| X168 | Exportar PDF/CSV | PARCIAL | PARCIAL | CSV/PDF com permissão (`report/TalkXCampaignReport.tsx:231,239`, `lib/talkxReportPdf.ts`); sem trilha de quem exportou | Trilha | P2 |
| X169 | Compartilhar por link/e-mail | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Nenhum botão de compartilhar no relatório | Link/menu | P3 |
### Talk X V4 — Fase 13 · Importação e CRM
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| X170 | Tabelas e RPCs de ingestão da importação | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Nenhuma tabela de importação em `docs/contexto/supabase/tables.md`; fixture 15 "não aplicável" | Tudo | P2 |
| X171 | Tela de importação (entrada, envio, mapeamento, prévia) | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Nenhum componente | Tudo | P2 |
| X172 | Duplicados + aplicação com carteira/consentimento/supressão | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Nenhum componente | Tudo | P2 |
| X173 | Sugerir vínculo CRM 360 e importar em lotes | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Nenhum componente | Tudo | P2 |
| X174 | Progresso, KPIs e fila de pendentes de vínculo | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Nenhum componente | Tudo | P2 |
| X175 | Abas "CRM 360" e "Resolver Conflitos" | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Nenhum componente | Tudo | P2 |
### Talk X V4 — Fase 14 · Supressão e Analytics
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| X176 | RPCs de leitura da supressão | PARCIAL | PARCIAL | `talkx_suppression_list` e `talkx_suppression_activity` vivos sem consumidor; só `talkx_suppression_stats` é chamado (`useTalkXSuppression.ts:288`) | Ligar as 2 RPCs | P2 |
| X177 | Importar/exportar em lote (RPC) | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Nenhuma RPC de lote | RPCs | P2 |
| X179 | KPIs da supressão e Centro de proteção | PARCIAL | PARCIAL | `suppression/ProtectionGauge.tsx` montado; comparativo não conferido | Comparativos | P3 |
| X180 | Cinco filtros, busca, ordenação, grade | PARCIAL | PARCIAL | Sem evidência nova | Filtros restantes | P3 |
| X181 | Ações de linha, massa, editar/remover com trilha | PARCIAL | PARCIAL | Sem evidência nova (trilha no banco já existe: X071) | Massa + modais | P3 |
| X182 | Card Ações, Adicionar contato, Gerenciar motivos | PARCIAL | PARCIAL | "Gerenciar motivos" lista fixa `REASONS` e diz que a tabela "ainda não foi criada" (`TalkXSuppression.tsx:882,895`), mas `talkx_suppression_reasons` existe com 6 linhas | Ler/editar a tabela de motivos | P3 |
| X183 | Importar CSV/XLSX/TXT e exportar | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | grep "importar|exportar|csv" em `TalkXSuppression.tsx` = 0 | Tudo | P2 |
| X187 | Top segmentos, mapa de calor, melhor resultado | PARCIAL | PARCIAL | Top segmentos/ranking pelas RPCs (`TalkXAnalytics.tsx:213,226`); mapa de calor calculado no cliente (`TalkXAnalytics.tsx:161-168`) com a RPC viva sem uso | Usar `talkx_campaign_heatmap` | P2 |
| X188 | Insights com ações que aplicam de verdade | PARCIAL | PARCIAL | Ações só navegam (`useTalkXInsights.ts:14`: new-campaign/templates/campaigns) | Ações que aplicam | P2 |
### Talk X V4 — Fase 15 · Ajuda
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| X190 | 8 tópicos e 5 guias | PARCIAL | PARCIAL | 6 arquivos em `docs/talkx/help/` (1 guia) | 2+ tópicos e 4 guias | P3 |
| X191 | Checklist, suporte, especialista, vídeos | BLOQUEADO | BLOQUEADO | Sem link de suporte/vídeo em `help/TalkXHelpCenter.tsx` | Dono: canal de suporte/especialista/vídeos (N40) | P3 |
### Talk X V4 — Fase 16 · Qualidade e release
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| X192 | Acessibilidade nas 17 telas | PARCIAL | PARCIAL | Sem passada nova documentada | Passada nas 17 | P2 |
| X193 | Telas menores 1280/1024/390 | PARCIAL | PARCIAL | Sem evidência nova | Passada nas 17 | P2 |
| X194 | Desempenho por tela | PARCIAL | PARCIAL | Telas em lazy (`TalkXView.tsx:47-57`); orçamento não medido | Orçamento de carga | P2 |
| X195 | Régua visual como trava | BLOQUEADO | BLOQUEADO | `e2e-talkx.yml` não está nos checks obrigatórios (`scripts/ci/github-settings-baseline.json`) | Fixtures 17/17 + decisão do dono (janela/CI) | P2 |
| X196 | Banco limpo (replay, ledger, permissões) | PARCIAL | PARCIAL | Ledger registra 13 migrations Talk X de 11/10 com 0 statements (`docs/contexto/supabase/migrations.md`), e 4 funções delas não existem no banco: `talkx_segment_health`, `talkx_campaign_timeline_page`, `talkx_insights`, `talkx_refresh_local_attributes` | Reaplicar de fato e reconciliar | P1 |
| X197 | Documentação refeita por evidência | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Sem reescrita; `tracking/talkxHealth.ts:4` e `TalkXInteractiveEditor.tsx:26` descrevem banco que já mudou | Reescrever | P3 |
| X198 | Aceite visual 17/17 com o dono | BLOQUEADO | BLOQUEADO | Depende de X004/X195 | Dono | P1 |
| X199 | 1ª campanha para clientes + 7 dias | BLOQUEADO | BLOQUEADO | Depende de X035 | Dono: piloto | P1 |
| X200 | Release e encerramento | BLOQUEADO | BLOQUEADO | Depende de X198/X199 | — | P3 |

### 17 telas do mock × componente real
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| T01 | Campanhas · visão geral | PARCIAL | PARCIAL | `TalkXOverview.tsx` (KPIs RPC, colunas do mock, massa) | Lista paginada no servidor (X078) | P2 |
| T02 | Segmentos · biblioteca | PARCIAL | PARCIAL | `TalkXSegments.tsx:448` | Colunas/detalhes (X115/X116) | P3 |
| T03 | Segmentos · criar/editar | PARCIAL | PARCIAL | `segments/TalkXSegmentBuilder.tsx`; abas desabilitadas `TalkXSegments.tsx:402-405` | X100–X113 | P2 |
| T04 | Templates · biblioteca | PARCIAL | PARCIAL | `TalkXTemplates.tsx` | Aprovação, galeria (X089/X090) | P3 |
| T05 | Templates · criar/editar | PARCIAL | PARCIAL | `TalkXTemplateEditor.tsx` | Upload, interativo, nota (X095–X098) | P2 |
| T06 | Lista de supressão | PARCIAL | PARCIAL | `TalkXSuppression.tsx` | Importar/exportar, motivos (X177/X182/X183) | P2 |
| T07 | Analytics | PARCIAL | PARCIAL | `TalkXAnalytics.tsx` | Calor e insights do servidor (X187/X188) | P2 |
| T08 | Nova campanha | PARCIAL | PARCIAL | `TalkXCampaignWizard.tsx` | Multi-segmento, upload, botões, CRM 360 (X125–X130) | P1 |
| T09 | Revisão final e confirmação | PARCIAL | PARCIAL | `TalkXWizardDelivery.tsx` | Checagens e confirmações gravadas (X120/X121) | P1 |
| T10 | Campanha agendada | PARCIAL | PARCIAL | `TalkXCampaignScheduled.tsx` | Throttle (X137) | P2 |
| T11 | Monitor ao vivo | PARCIAL | PARCIAL | `TalkXLiveMonitor.tsx` (leitura direta `:106`) | RPC do painel (X140/X144) | P1 |
| T12 | Campanha em andamento | PARCIAL | PARCIAL | `TalkXCampaignRunning.tsx:42-47` | Conteúdo das abas (X155) | P2 |
| T13 | Campanha pausada | PARCIAL | PARCIAL (órfã) | `TalkXCampaignPaused.tsx` roteada (`talkxRoute.ts:197`) | 8 abas, checklist, linha do tempo (X157–X160) | P2 |
| T14 | Relatório de campanha concluída | PARCIAL | NÃO IMPLEMENTADO | `report/TalkXCampaignReport.tsx` roteado para `completed` | Período, abas, compartilhar (X163/X166/X167/X169) | P1 |
| T15 | Importação e vinculação CRM 360° | NÃO IMPLEMENTADO | NÃO IMPLEMENTADO | Nenhum componente; fixture 15 "não aplicável" | Tela inteira (X170–X175) | P2 |
| T16 | Ajuda do Talk X | PARCIAL | PARCIAL | `help/TalkXHelpCenter.tsx` | Conteúdo e suporte (X190/X191) | P3 |
| T17 | Estados do sistema e modais | PARCIAL | PARCIAL | `kit/states.tsx`, `__dev__/TalkXKit.tsx` | CRM indisponível nas telas (X048), modais restantes (X049) | P3 |

### 3ª leva — cartões Talk X sem X correspondente
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| TL-001 | E2E "wizard advances to step 2" | NÃO VERIFICÁVEL | NÃO VERIFICÁVEL | Teste em `e2e/talkx.spec.ts:213`; precisa de run verde do `e2e-logado` na main | Conferir o último run | P2 |
| TL-096 | N04 — números para o ensaio (trava X035) | BLOQUEADO | BLOQUEADO | `docs/talkx/v4/DECISOES.md` | Resposta do dono | P0 |
| TL-097 | N36 — funil Bitrix24 (trava X039) | BLOQUEADO | BLOQUEADO | `docs/talkx/v4/DECISOES.md:87` | Resposta do dono | P1 |
| TL-098 | N40 — suporte/especialista/vídeos (trava X191) | BLOQUEADO | BLOQUEADO | `docs/talkx/v4/DECISOES.md` | Resposta do dono | P1 |
| TL-099 | Revogar token GitHub (E08) | NÃO VERIFICÁVEL | BLOQUEADO | Ação fora do repo; nada a conferir no código | Confirmação do dono | P1 |
| TL-179 | Afirmações falsas nos docs | PARCIAL | PARCIAL | Ex.: `tracking/talkxHealth.ts:4-5`, `TalkXInteractiveEditor.tsx:26`, fixture 14, modal de motivos (`TalkXSuppression.tsx:895`) | Junto com X197 | P3 |
| TL-180 | E95 vínculo/pendentes/sugestões de conversão | PARCIAL | PARCIAL | Só o badge CRM 360 (`docs/talkx/help/segmentacao-crm-360/badge-crm-360.md`) | Depende de X036 | P2 |

## Fechados desde 11/10
| ID | Funcionalidade | Evidência | Commit/PR se souber |
|---|---|---|---|
| X018 | Limites por minuto/dia/conexão somando os motores | `docs/contexto/supabase/functions/public/talkx_multiplix_connection_sent_count__*.sql:16-39` soma `talkx_recipients` + `multiplix_delivery_items` + `multiplix_recipients` (regressão MX04 corrigida); usado por `talkx_connection_send_budget` | migration `20261009031223` revisada em 16/10 (lote #1976/#1982); NÃO VERIFICADO teste com 2 motores no mesmo número |
| X019 | Envio pela conexão escolhida com ritmo | Mesmo orçamento compartilhado de X018; `talkx-send/x019-connection-budget.test.ts` | idem |
| X051 | Fluxo único pausar/retomar/cancelar | `useTalkXLifecycle` usado em Scheduled, WizardDelivery, LiveMonitor, Paused, Overview, Running | #2555 |
| X052 | Aba e campanha na URL | `talkxRoute.ts:34,46` (`campaign`/`segment`/`template`) | #2556 (E2E) |
| X054 | Busca ⌘K do módulo | `hooks/integrations/useTalkXCommandItems.ts:25-32` montado em `components/keyboard/CommandPaletteHost.tsx` | #2793, #2869 |
| X055 | Prancha `TalkXKit` e matriz tela×estado | `pages/ViewRouter.tsx:11,100` (`talkx-kit`), `kit/forcedState.ts`, `docs/talkx/ESTADOS.md` | #2789 |
| X058 | Fila por segmento e lista paginada | `talkx_campaign_queue_by_segment` (`report/TalkXCampaignReport.tsx:123`) + `talkx_campaign_recipients_page` com `p_segment_id` | #2430, migration `20261108203000` |
| X059 | Campanha recorrente | Colunas `recurrence_*` vivas; `schedule_next_talkx_recurrence` chamado em `talkx-scheduler/index.ts`; tela 10 grava (`TalkXCampaignScheduled.tsx:381`) | — |
| X065 | A/B completo com vencedor | `decide_talkx_ab_winner`/`set_talkx_campaign_ab` vivos; entrada no wizard e decisão em `tracking/TalkXAbTestResults.tsx` (tela 12) | #3262, #3271, #3272, #3274 |
| X067 | Envio de teste com trilha e limite | `tracking/TalkXTestSendCard.tsx` em `TalkXWizardDelivery.tsx`; `talkx_test_sends`/`talkx_test_send_claims` vivos. Ressalva: leitura da trilha depende de `20261127160000` (fora do snapshot de 25/11) | #3409, #3410 |
| X070 | Tabela de motivos de supressão | `talkx_suppression_reasons` viva (6 linhas), FK `talkx_blacklist_reason_code_fk`. Tela não usa (ver X182) | #2817, `20261108100000` |
| X071 | Trilha da supressão e fim do DELETE físico | Triggers vivos `trg_talkx_blacklist_audit` e `trg_talkx_blacklist_no_delete` (`docs/contexto/supabase/tables/public/talkx_blacklist.md`) | `20261011003007`, #3027 |
| X073 | Lidas/conversões/receita em `talkx_overview_stats` | Função viva com chaves `conversions`, `revenue`, `read`, `funnel`, `previous` | `20261011000014` |
| X074 | Mapa de calor, top segmentos, ranking (RPCs) | `talkx_campaign_heatmap`, `talkx_top_segments`, `talkx_campaign_ranking` vivos; os 2 últimos chamados em `TalkXAnalytics.tsx:213,226` | #2833, #2837 |
| X076 | Infra de IA (`talkx-ai`) | Tabela `talkx_ai_requests` viva (ledger `20261122200000`, 13 statements); `hooks/talkx/useTalkxAi.ts` usado no wizard, construtor e insights | #3327, #3339, #3346 |
| X077 | KPIs da Visão geral pela RPC com comparativo | `TalkXOverview.tsx:300-302,394-397` (`useTalkXOverviewStats`, `previous`) | — |
| X079 | Tabela nas colunas do mock | `TalkXOverview.tsx:315-340` sobre `TalkXTable` | — |
| X080 | Ações de linha persistidas | `useCampaignRowActions` em `TalkXOverview.tsx` + `duplicate_talkx_campaign`/`delete_talkx_campaign` vivos + lifecycle X051 | #2555 |
| X082 | Painel lateral (Talk X, ações, últimas, dica do dia) | `TalkXOverview.tsx:99,552,560` | — |
| X083 | Colunas canal/ícone/mídia/interativo/arquivo | Colunas `channel`, `icon`, `interactive`, `media_file_name`, `media_size_bytes`, `archived_at` vivas em `talkx_templates` | `20261011000020` |
| X086 | RPCs de métricas de template | `talkx_template_metrics`, `talkx_template_library_kpis`, `talkx_template_stats`, `talkx_template_library_stats` vivos | `20261108202000`, `20261117120000` |
| X091 | KPIs e "Desempenho deste template" pelas RPCs | `useTalkXTemplateStats` em `TalkXTemplateEditor.tsx` e `TalkXTemplates.tsx` | `20261117120000` |
| X092 | Rail: mais convertidos | `useTalkXTemplatesConversion` em `TalkXTemplates.tsx` (`talkx_conversions` ainda 0 linhas) | — |
| X093 | Importar/exportar templates | `TalkXTemplateImportDialog.tsx` + exportar CSV/JSON (`TalkXTemplates.tsx:143,152,408-411`) | #3175 |
| X094 | Tela 05 no shell (rota, sub-abas) | Sub-aba pelo endereço `ttab` (`TalkXTemplateEditor.tsx:69,230,288`) | — |
| X114 | Biblioteca de segmentos: KPIs, filtros, grade, paginação | `TalkXSegments.tsx:47-58,448` (KPIs RPC, página na URL, grade); paginação no cliente | #2240 |
| X118 | Gerenciador de links rastreáveis | `links/TalkXLinksManager.tsx` montado em `TalkXCampaignWizard.tsx` (`talkx_upsert_link`) | — |
| X131 | Resumo da campanha calculado no servidor | `useTalkXCampaignSummary.ts:92` → `talkx_resolve_audience`, usado em `TalkXCampaignWizard.tsx:816` | — |
| X138 | Tela 10: calendário pt-BR e linha do tempo | `TalkXCampaignScheduled.tsx:3,26,45` (`ptBR`, `TalkXScheduleTimeline`) | — |
| X142 | Progresso por segmento e pré-checagem de retomada | `talkx_campaign_segment_progress` e `talkx_campaign_resume_precheck` vivos e chamados (`useTalkXSegmentProgress.ts`, `useTalkXServerResumePrecheck.ts`) | #2874, `20261012115900` |
| X143 | Rota por situação + URL | `talkxRoute.ts:189-205` (`screenForStatus`), `TalkXView.tsx:411-414` | — |
| X148 | "Saúde da campanha" montada | `tracking/TalkXHealthCard.tsx` no `TalkXLiveMonitor.tsx` (dado derivado no cliente — ver X140) | — |
| X151 | Ações por linha: conversa, reenviar, bloquear | `tracking/TalkXRecipientRowActions.tsx:107,144,169` montado em `TalkXLiveMonitor.tsx:347` | #2969 |
| X154 | Tela 12: Ações da campanha e Configurações | `tracking/TalkXCampaignActionsCard.tsx` em `TalkXCampaignRunning.tsx`; aba `config` (`:45`) | — |
| X156 | Tela 13 roteada | `talkxRoute.ts:197-198` + `TalkXView.tsx:452` (deixou de ser órfã) | — |
| X164 | Relatório: 4 séries, funil, mapa de calor | `report/TalkXReportPerformance.tsx:114-117`, `TalkXReportFunnel`, `TalkXReportHeatmap` em `TalkXCampaignReport.tsx` | #2550, #3156 |
| X178 | Hook único + paginação no servidor (supressão) | `useTalkXSuppression.ts:195` (`.range`) usado em `TalkXSuppression.tsx`; hook morto removido | #2071 |
| X184 | Atividade recente da supressão | `TalkXSuppression.tsx:196-200,692,841` lendo `talkx_campaign_events` | — |
| X185 | Analytics: filtros, KPIs com comparativo, Comparativo de períodos | `TalkXAnalytics.tsx:103,259,716` | — |
| X186 | Analytics: performance e funil | `analytics/AnalyticsPerformanceChart.tsx` e `analytics/AnalyticsFunnel.tsx` montados em `TalkXAnalytics.tsx`; funil vem de `talkx_overview_stats` | — |
| TL-002 | Hook morto com DELETE físico | `useTalkXSuppression.ts`: grep `.delete()` = 0 | #2071 |

Já concluídas em 11/10 (37, não revalidadas, sem sinal de regressão): X001, X005; X006–X009; X010–X017 e X020–X022; X024–X034; X042–X047; X072; X099; X189.

## Fachadas e promessas visíveis que não funcionam
- Nova campanha deixa marcar **vários segmentos** e mostra a contagem da união, mas a campanha grava só o primeiro: `src/components/talkx/useCampaignEditor.ts:973` (`segmentIds[0]`); a tabela `talkx_campaign_segments` está vazia no banco.
- Supressão → "Gerenciar motivos" mostra lista fixa e o texto "depende da tabela de motivos do módulo (ainda não criada)" (`src/components/talkx/TalkXSuppression.tsx:882,895`), mas a tabela `talkx_suppression_reasons` existe com 6 motivos.
- Segmentos: abas "Regras Avançadas", "Audiências", "Modelos" e "Insights com IA" aparecem, mas estão desabilitadas (`src/components/talkx/TalkXSegments.tsx:402-405`).
- Construtor de segmento: "Publicar segmento" e "Salvar" fazem a mesma gravação; não existe rascunho separado (`src/components/talkx/segments/TalkXSegmentBuilder.tsx:199`).
- Nova campanha: cartão de origem "CRM 360°" aparece, mas está desabilitado (`src/components/talkx/TalkXCampaignWizard.tsx:452`).
- Insights (Analytics/Visão geral) prometem ação, mas os botões só navegam para outra tela (`src/hooks/integrations/useTalkXInsights.ts:14`).
- Templates → arquivar/duplicar/excluir (#3426) chamam `archive_talkx_template`, `duplicate_talkx_template` e `delete_talkx_template` (`src/hooks/integrations/useTalkXTemplates.ts:186-211`); essas funções não estavam no banco em 25/11 e a migration `20261126213000` é posterior ao snapshot — se não tiver sido aplicada, os botões falham. NÃO VERIFICADO.
- Banco: 13 migrations Talk X de 11/10 estão no ledger com 0 statements; 4 funções delas não existem (`talkx_segment_health`, `talkx_campaign_timeline_page`, `talkx_insights`, `talkx_refresh_local_attributes`) — o ledger diz "aplicado" e o banco não tem (`docs/contexto/supabase/migrations.md`).
- Monitor: a "Saúde da campanha" é calculada no navegador; o comentário `src/components/talkx/tracking/talkxHealth.ts:4-5` diz que a RPC `talkx_monitor_panel` não existe, mas ela existe no banco e não é usada.
- Régua visual: a fixture da tela 14 declara "o Talk X não expõe rota de relatório" (`e2e/fixtures/talkx-demo/14-relatorio-campanha-concluida.json`), mas o relatório existe — a tela 14 fica fora da régua.
- Placar oficial `docs/talkx/v4/STATUS.md` mostra 2/200 etapas; o código prova 77.
