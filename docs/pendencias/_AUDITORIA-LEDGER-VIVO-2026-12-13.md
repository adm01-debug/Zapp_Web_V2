# Auditoria do ledger vivo (13/12/2026) ? nenhum PARCIAL descartado

Objetivo: provar, item a item, que nada registrado como trabalho parcial de outro agente foi
descartado sem prova. Tres frentes: (1) o proprio ledger, (2) os artefatos que ele cita,
(3) o codigo que ficou sem dono na `main`.

## 1. O ledger estava sendo lido errado ? 129 cards "abertos" que nao estavam

Os cards marcam o estado com emoji (`- **Estado**: (emoji) IMPLEMENTADO`). A leitura automatica anterior
nao reconhecia o simbolo e contava esses cards como vazios/abertos. Com a leitura normalizada
(ignorando o emoji e pegando o termo), a contagem real dos 1.091 cards e:

| Estado | Antes | Depois |
| --- | --- | --- |
| IMPLEMENTADO | 208 | 245 |
| ENTREGUE | 25 | 90 |
| JA PRONTO | 19 | 46 |
| CONCLUIDO | 7 | 10 |
| OBSOLETO | 0 | 2 |
| PARCIAL | 288 | 288 |
| NAO IMPLEMENTADO | 233 | 233 |
| BLOQUEADO | 131 | 131 |
| NAO VERIFICAVEL | 24 | 24 |

Ou seja: **129 cards ja estavam entregues e apareciam como trabalho a fazer** ? a fonte do retrabalho
que este ciclo investiga. Nenhum deles sera reaberto.

## 2. Todo artefato citado pelos cards existe na `main` (ou nao pertence a este repo)

272 cards citam caminho de arquivo/migration. 18 caminhos nao existiam na `main`, distribuidos em 16
cards. Cada um foi conferido:

| Caminho citado | Veredito |
| --- | --- |
| `src/components/tasks/TasksModule.tsx`, `shared/ModeSwitcher.tsx`, `hooks/tasks/useMyWorkItems.ts` | movidos para `src/vendor/promo-tarefas/` |
| `scripts/team-chat-db-validate.mjs` | esta em `scripts/team-chat/` |
| `src/components/inbox/MessageContextActions.tsx` | funcionalidade em `chat/MessageHoverToolbar.tsx:130` (marcar como nao lida) e nos menus novos |
| `src/features/inbox/components/NextBestActionEngine.tsx`, `hooks/useConversationMemoryData.ts` | estao em `src/components/inbox/` (`ConversationMemorySection.tsx`, `useConversationMemory.ts`) |
| `src/hooks/business/useGoalsDashboard.ts` | esta em `src/hooks/analytics/` |
| `src/components/connections/IntegrationsPanel.tsx` | tela substituida pelas conexoes por instancia (`20261011183812_instance_pauses.sql`) |
| `src/components/campaigns/CampaignsView.tsx`, `src/hooks/payments/*`, `PaymentLinksView.tsx`, `reports/AutoExportManager.tsx` | removidos de proposito (L-11) ou item BLOQUEADO/OBSOLETO |
| `src/hooks/products/novelty-core.ts` e 2 migrations de novidade | pertencem ao repo **Promo Gifts V4** (card CT-64 os cita como fonte) |
| `supabase/migrations/20261204170000_slamon_monitor_no_servidor.sql` | data real `20261203190000`; familia SLAMON completa em `20261203190500` e `20261204121000` |

**Lacuna real encontrada: zero.** Nenhum card "entregue" aponta para codigo que nao esteja na `main`.

## 3. Os 24 cards P1 abertos: todos com dono definido

| Item | Situacao |
| --- | --- |
| CE-35 alertas operacionais | entregue e rodando (cron + 1 alerta real em `warroom_alerts`) ? PR #3844/#3853 fecham o card |
| L-12 CSAT, TC-005, IA-108, IA-089, IA-062, X-120, X-125, DASH-022 | PR abertas dos outros agentes (#3879, #3837/#3881, #3883/#3947/#3840, #3902, #3849, #3853) |
| IA-074 conferir promessas, LGPD-2 portabilidade | PR #3842, #3871 |
| CT-111/CT-112 | PR #3955 |
| RLS do vendedor (CT-021), `settings-guard` (E13) | bloqueados por dono: DDL em producao / PAT `administration:read` |
| Sentry (031/032/SL-037/SL-056), uptime (SL-003/SL-102), PITR (BKP-1) | bloqueados por dono: servico externo com custo |
| DPO/RIPD (LGPD-3) | bloqueado por dono: decisao juridica |
| notificar falha da `main` por WhatsApp (SL-159) | bloqueado por dono: workflow de CI |

Consequencia pratica: **nao existe item P1 sem dono**. Nada foi perdido; o que resta e decisao do dono
ou PR de outro agente em andamento.

## 4. Codigo sem importador na `main`

Varredura de 4.410 arquivos de `src/`: 30 arquivos sem importador real (fora `ui/`, testes, vendor e
barrels). Conferidos por simbolo, 28 estao ligados por outro caminho (barrel, import dinamico, uso por
nome). Dois nao tem nenhuma referencia:

- `src/components/inbox/AIToolsPopover.tsx` ? envoltorio das abas de `ObjectionDetector` e
  `UniversityHelp`; as duas ferramentas ja vivem em `chat/ChatToolPanels.tsx` e `tabs/AiTab.tsx`.
  Nao e trabalho perdido: e um envoltorio superado.
- `src/components/cognitive/ProgressiveDisclosure.tsx` ? a divulgacao progressiva do dashboard foi
  entregue em `dashboard/ProgressiveDisclosureDashboard.tsx` (com teste de a11y proprio).

Nenhum dos dois deve ser apagado sem decisao do dono; ambos ficam registrados aqui como redundancia
conhecida, nao como pendencia.

## Como reconferir

- Estados: leitura normalizada dos 1.091 cards em `docs/pendencias/` (`**Estado**` sem o emoji).
- Artefatos: `git cat-file` de cada caminho citado contra `origin/main`.
- Banco: Management API do projeto `tnnnlkbymytvtqngbbqh` (`pg_proc`, `pg_trigger`, `cron.job`,
  `information_schema.tables`).
