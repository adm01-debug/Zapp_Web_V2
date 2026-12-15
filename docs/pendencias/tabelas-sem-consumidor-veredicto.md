# Tabelas de produção sem consumidor no código — veredicto

- **Estado**: OBSOLETO (2 tabelas) · NÃO É ÓRFÃ (as demais)
- **Prioridade**: P3
- **Origem**: auditoria de 12/12/2026 que cruzou `public` em produção com o código (`src/`, `supabase/functions/`).

## Por que este doc existe

O ledger é a fonte única para decidir exclusão. Tabela sem consumidor é o único tipo de "código morto" que
não aparece em `docs/pendencias/ca-digo-morto-de-ui-c16.md` — e um agente futuro pode tanto **refazer** o
trabalho de ligar uma tabela que já tem substituto vivo, quanto **dropar** uma tabela que a edge usa por
service_role (invisível ao grep do front). Este doc fecha as duas pontas com evidência.

## Veredicto

| Tabela | Linhas em produção | Veredicto | Evidência |
|---|---|---|---|
| `campaign_ab_variants` | 0 | **OBSOLETO** — legado do módulo antigo de campanhas (FK para `public.campaigns`). O teste A/B vivo é `talkx_template_variants` + `talkx_campaigns.ab_*`. | `docs/talkx/ARQUITETURA.md:86` já registra a substituição; RPCs `set_talkx_campaign_ab` e `decide_talkx_ab_winner` existem em produção (conferido 13/12/2026) e a UI as usa: `src/components/talkx/tracking/TalkXAbTestResults.tsx:11` e `src/components/talkx/TalkXCampaignRunning.tsx:524` |
| `copilot_usage` | 0 | **OBSOLETO** — Fase 15 (CV-141-150) criou a tabela de custo do copiloto, mas nenhum código grava ou lê. O consumo é medido em `ai_usage_logs`. | Único hit no código: `src/integrations/supabase/types.ts:4068` (tipo gerado). Zero hits em `supabase/functions/`. `logAiUsage` (`supabase/functions/_shared/ai-usage.ts:3`) grava em `ai_usage_logs` e é usado pelo `copilot-live` (`supabase/functions/copilot-live/index.ts:66`); o painel é o `AIUsageDashboard`. |
| `catalog_rate_limits` | 5 | **NÃO É ÓRFÃ** — gerenciada pela edge por service_role, invisível ao grep do front. | `supabase/functions/promogifts-catalog/index.ts:210` usa a RPC `catalog_rate_limit_hit`, que existe em produção e é o único caminho que escreve a tabela. |
| `sicoob_contact_mapping` | — | **NÃO É ÓRFÃ** — inativa por decisão de produto D2. | `docs/pendencias/desligar-sicoob-bridge-d2-c10011.md` |
| `ai_budget_reservations` | — | **NÃO É ÓRFÃ** — reservas do worker de IA, service_role. | consumida pelo worker/cron de budget de IA |
| `link_preview_cache_metrics` | — | **NÃO É ÓRFÃ** — telemetria escrita por cron e lida no painel de admin. | policies de leitura admin + cron de link preview |
| `talkx_segment_versions` | — | **NÃO É ÓRFÃ** — versionamento por trigger, lido por RPC de restauração. | 2 funções de trigger + RPC de restore |

## Ação

Nenhuma remoção agora: dropar `campaign_ab_variants` e `copilot_usage` é DDL em produção e depende de janela
autorizada pelo dono. Enquanto isso, o registro impede que outro agente implemente consumidor para as duas —
o substituto já está entregue em ambos os casos.

## Critério de aceite

- [x] Toda tabela de `public` sem referência no código tem veredicto e evidência neste doc ou em doc do ledger já existente.
- [x] Distinção entre "sem consumidor de verdade" e "consumidor service_role/cron/trigger" verificada caso a caso.
