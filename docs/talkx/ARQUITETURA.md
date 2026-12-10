# Talk X · Campanhas — Arquitetura do Módulo

> Gerado em 2026-09-08 · Commit base: `80f139c6` · Graphify: 12.097 nodes
>
> **⚠️ Correções pendentes (auditoria de 2026-09-29):** `TalkXSegmentBuilder.tsx` citado abaixo
> **não existe** (builder é inline em `TalkXSegments.tsx`). `TalkXCampaignReport.tsx` existe em `report/` e está
> ligado em `TalkXView.tsx`: `completed` abre o relatório (`?screen=report`); `cancelled` abre o Monitor. `TalkXCampaignPaused.tsx` (TL-075) **passou a existir** e já está
> ligado em `TalkXView.tsx`: `paused` abre a tela própria (antes abria `TalkXCampaignRunning`). "Lidas/`read_at` E87 ✅" e "Tempo médio E88 ✅"
> são falsos (`read_at` não existe). "E94 ✅ via `ContactImportDialog`": arquivo apagado em `ef300d1`. "E97 ✅": há
> 11 `AlertDialog` diretos. "Ajuda não implementada": `TalkXHelp` existe (Dialog estático). O diagrama de estados
> omite `scheduled → draft` (Cancelar agendamento). Reescrita completa na etapa X197 do
> [plano vigente](./PLANO_TALKX_V4_200_ETAPAS_2026-10-01.md); o [plano V3](./_arquivo/PLANO_TALKX_V3_100_ETAPAS_2026-09-29.md)
> e a [auditoria](./_arquivo/AUDITORIA_PLANO_TALKX_2026-09-29.md) estão no arquivo.

---

## Diagrama de Componentes

```mermaid
graph TD
  LV[lazyViews.ts] -->|dynamic_import| TV[TalkXView.tsx]
  TV -->|Visão Geral| TO[TalkXOverview.tsx]
  TV -->|Segmentos| TS[TalkXSegments.tsx]
  TV -->|Templates| TT[TalkXTemplates.tsx]
  TV -->|Lista Supressão| TSup[TalkXSuppression.tsx]
  TV -->|Analytics| TA[TalkXAnalytics.tsx]
  TV -->|Nova Campanha| TW[TalkXCampaignWizard.tsx]
  TV -->|Monitor| TM[TalkXLiveMonitor.tsx]

  TO & TS & TSup & TA --> |useTalkX| HT[useTalkX.ts]
  TO & TS --> |useTalkXSegments| HS[useTalkXSegments.ts]
  TM --> |useTalkXMonitor E02| HM[useTalkXMonitor.ts]
  TT --> |useTalkXTemplates| HTm[useTalkXTemplates.ts]
  TW --> |useCampaignEditor| HE[useCampaignEditor.ts]

  HT & HS & HM & HTm & HE --> SB[Supabase Cloud\ntnnnlkbymytvtqngbbqh]

  SB -->|talkx_campaigns| DB1[(talkx_campaigns)]
  SB -->|talkx_recipients| DB2[(talkx_recipients)]
  SB -->|talkx_segments| DB3[(talkx_segments)]
  SB -->|talkx_templates| DB4[(talkx_templates)]
  SB -->|talkx_blacklist| DB5[(talkx_blacklist)]
  SB -->|talkx_campaign_events| DB6[(talkx_campaign_events)]

  CRON[pg_cron\ntalkx-scheduler-1min] -->|HTTP/pg_net| EF1[edge: talkx-scheduler]
  EF1 --> DB1
  EF1 -->|invoca| EF2[edge: talkx-send]
  EF2 --> DB2
  EF2 -->|Evolution API| WA[WhatsApp / Evolution]
  WA -->|webhook| EF3[edge: evolution-webhook]
  EF3 -->|DELIVERY_ACK/READ\n→ E87| DB2
```

---

## Métrica → Fonte de Dado

| Métrica exibida | Fonte real | Etapa que libera |
|---|---|---|
| Enviadas / Falhas / Progresso | `talkx_recipients.status`, `sent_at`; `talkx_campaigns.sent_count/failed_count` | **existe** |
| Contatos alcançados | `count(distinct contact_id) where sent_at is not null` | **existe** |
| Ritmo de entrega (gráfico) | `rateByMinute` via `useTalkXMonitor` → `talkx_recipients.sent_at` | **E02 ✅** |
| Elapsed (timer ao vivo) | `useEffect + setInterval` → sem `Date.now()` no render | **E02 ✅** |
| Entregues / Lidas | `talkx_recipients.delivered_at / read_at` via `external_id` + webhook | **E87 ✅** |
| Respondidas / Taxa / Tempo médio | `talkx_recipients.replied_at` | **E88 ✅** |
| Cliques / Conversões / ROI | `talkx_links`, `talkx_link_clicks`, `talkx_conversions` | **E90 ✅** |
| Opt-outs / Suprimidos / LGPD | `talkx_blacklist_active.reason_code` | E51, E57 |
| Campanhas protegidas | `talkx_campaigns.respect_suppression` | E63 |
| vs. média / benchmarks | `talkx_campaign_metrics` + `talkx_benchmarks()` | **E89 ✅** |
| Fila por segmento | `talkx_campaign_segments` | E75 |
| Insights / IA | heurísticas reais (rótulo "Insights"); IA só com flag | **E92 ✅** |
| **NÃO implementar** | Homens/Mulheres, RFM, "+32% engajamento", "Média de 8.1k" | — |

---

## RPCs sem chamador (C8, 2026-12-09) — não religar

Existem no banco, estão documentadas e **ficam sem chamador, sem drop**. Cada uma tem a versão integrada ao lado.

| RPC / tabela | Substituída por | Regra |
|---|---|---|
| `talkx_campaign_send_payload` | helper TS `supabase/functions/_shared/talkx-interactive-send.ts`, usado em `talkx-send/process-recipient.ts:516-518` e `:683` | Espelho SQL (teste/diagnóstico). O envio real usa o TS; se divergirem, **vale o TS**. Não ligar as duas. |
| `talkx_increment_delivered` | `record_talkx_recipient_receipt(p_external_id, p_connection_id, p_event)` | Entrega conta uma vez por destinatário, junto do recibo, na mesma transação. Único caminho que altera `talkx_campaigns.delivered_count`. Chamar a antiga por fora duplica a entrega (não é idempotente). |
| `talkx_template_library_kpis` | `talkx_template_library_stats(p_days, p_top)` (X091) | A antiga usa média simples de taxas por campanha, sem base mínima (F08: ranking só com 50+ enviados) e janela fixa de 90 dias. |
| `talkx_template_metrics` | `talkx_template_stats(p_template_id, p_from, p_to)` (X091) | Entrega e duração são métricas da campanha (`talkx_campaign_report`), não do template. Taxa de entrega no cartão do template = estender `talkx_template_stats`, não religar esta. |
| `campaign_ab_variants` (tabela) | `talkx_template_variants` + `talkx_campaigns.ab_*`, `decide_talkx_ab_winner`, `set_talkx_campaign_ab` | Legado do módulo antigo de campanhas (FK para `public.campaigns`). |

`talkx_ai_requests` **não** é órfã: a edge `talkx-ai` usa o nome por constante (`TABELA_TRILHA`, `supabase/functions/talkx-ai/index.ts:44`), o que o detector de órfãos por texto não enxerga.

---

## Tela → Componente → Etapa

| Tela (mock) | Componente principal | Etapas chave |
|---|---|---|
| 01 Visão geral | `TalkXOverview.tsx` | E13, E14, E17, E18, E21–E30 |
| 02 Segmentos biblioteca | `TalkXSegments.tsx` | E31, E32, E36, E89 |
| 03 Segmentos criar | `TalkXSegmentBuilder.tsx` | E33–E35, E37–E39 |
| 04 Templates biblioteca | `TalkXTemplates.tsx` | E41, E42, E48 |
| 05 Templates editor | `TalkXTemplateEditor.tsx` | E43–E47, E49 |
| 06 Lista supressão | `TalkXSuppression.tsx` | E51–E59 |
| 07 Analytics | `TalkXAnalytics.tsx` | E21, E86, E89, E90, E92 |
| 08 Nova campanha | `TalkXCampaignWizard.tsx` | E61–E64, E66, E68 |
| 09 Revisão final | `TalkXWizardDelivery.tsx` (`TalkXWizardReview`) | E67 |
| 10 Campanha agendada | `TalkXCampaignScheduled.tsx` (novo) | E69, E71 |
| 11 Monitor ao vivo | `TalkXLiveMonitor.tsx` | **E02 ✅**, E73–E76, E91, E92 |
| 12 Em andamento | `TalkXCampaignRunning.tsx` (novo) | E77, E78 |
| 13 Pausada/retomada | `TalkXCampaignPaused.tsx` (novo) | E79–E81 |
| 14 Relatório concluída | `TalkXCampaignReport.tsx` (novo) | E82–E85, E90 |
| 15 Importação/CRM 360 | sem tela dedicada — `ContactImportDialog` (Contatos) para CSV; `TalkXCRMBadge` no `TalkXContactSelector` para o badge | **E94 ✅** (CSV), E95 parcial (só badge) |
| 16 Ajuda | não implementado — botão "Ajuda" sem destino foi removido (#302) | E96 pendente |
| 17 Estados e modais | todos os `TalkX*.tsx` | E19, **E97 ✅** |

---

## Máquina de Estados das Campanhas

```mermaid
stateDiagram-v2
  [*] --> draft : create / duplicar
  draft --> scheduled : lançar com scheduled_at
  draft --> sending : lançar imediato
  scheduled --> sending : cron talkx-scheduler-1min ✅
  scheduled --> cancelled : cancelar
  sending --> paused : pausar (manual ou conexão perdida)
  paused --> sending : retomar
  paused --> cancelled : encerrar
  sending --> completed : pending=0
  sending --> cancelled : cancelar
  completed --> [*]
  cancelled --> [*]
```

---

## Convenção de Branch / Commit por Fase

```
feat/talkx-f0-remaining   E07–E10 (este branch)
feat/talkx-f1-design      E11–E20
feat/talkx-f2-overview    E21–E30
feat/talkx-f3-segments    E31–E40
feat/talkx-f4-templates   E41–E50
feat/talkx-f5-suppression E51–E60
feat/talkx-f6-wizard      E61–E70
feat/talkx-f7-lifecycle   E71–E85
feat/talkx-f8-backend     E86–E93
feat/talkx-f9-release     E94–E100
```

Commit format: `feat(talkx): E<NN> <título>` — `gate: tsc=0, ratchet=0` ao final de cada fase.
