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

## Rodada 13/12/2026 (noite) ? o que estava marcado como aberto e ja estava entregue

### DASH-025 (fechado)

`dashboard_contact_counts.myActive` usa `conversation_status = 'open'` na versao vigente em producao,
a migration `20261209040000` consta aplicada e o guard `scripts/ci/dashboard-contact-counts-myactive.unit.mjs`
passa `2/2` na `main`. Rodando o RPC sob claims de staff: 31 com o predicado regredido, 29 com `= 'open'`
? as exatamente 2 conversas atribuidas com `resolved` que nao devem entrar em "Minhas ativas".
Card passa a IMPLEMENTADO na PR #3971.

### CE-35 (ja entregue ? prova no card e aqui)

- `cron.job` de producao tem o job `ce35-ops-alertas`;
- `public.ops_alert_check()` e `public.ops_health_snapshot()` existem em `pg_proc`;
- 1 linha real em `public.warroom_alerts` com `dedupe_key like 'ops:%'` ? o detector ja disparou;
- a UI nao precisa de painel novo: a War Room ja le `warroom_alerts`.

O card continua sendo tratado pela PR #3844 (de outro agente); por isso esta prova ficou aqui, e nao no card.

### Os 63 cards abertos com re-verificacao de 10/12/2026

Sao os que o ledger afirma terem sido reconferidos contra a `main` ? sao a lista confiavel de trabalho
aberto de verdade (58 P2, 5 P1). Cada um traz no proprio card a lente que o re-verificou e o motivo do
gap. Nenhum deles e "card velho": se o texto diz PARCIAL/N?O IMPLEMENTADO, o gap foi conferido em 10/12.

## Produção: o site canonico esta pausado (achado desta rodada)

- `https://zapp-web-v2.vercel.app` responde **HTTP 503** com `x-vercel-error: DEPLOYMENT_PAUSED`
  (corpo: `The deployment is currently unavailable / DEPLOYMENT_PAUSED`) ? para a raiz e para `/version.json`.
- `docs/DEPLOYMENT.md` declara esse dominio como **produção canonica** (branch `main`).
- O workflow `Front release targets (V2/V3)` falha em **todas** as execucoes recentes exatamente nesse job
  (`V2 ? alias Vercel`, 30 tentativas a cada 10 s, ultima leitura HTTP 503); o job `V3 ? dominio principal`
  passa.
- `https://zappweb.app.br` responde 200, mas o `version.json` dele traz `gitSha 7d08976c` com
  `builtAt 2026-12-01` ? esse SHA **nao pertence** ao repositorio `Zapp_Web_V2` (`git log` responde
  "not our ref"), logo e outro app (V3/Lovable), nao a producao canonica.

Consequencia: nada do que foi mergeado depois do pause esta no ar no dominio canonico. Despausar o projeto
`zapp_web_v2` (team `juca1`) depende da conta da Vercel ? nao ha token Vercel nas credenciais locais.

## Fila do Actions (bloqueia merge de toda PR, inclusive as de documentação)

- `CI/CD Pipeline` fica `queued` por mais de 1h40 por branch; `Contexto para agentes de IA` idem.
- Jobs leves concluem normalmente no mesmo periodo (`DB Guard (offline)` sucesso, `Automação local` sucesso),
  ou seja: o problema nao e cota de minutos nem repo privado parado ? e a fila/concorrencia dos jobs pesados.
- Efeito pratico: os 4 required checks nunca aparecem nas PRs e todas ficam `BLOCKED` mesmo com
  `mergeable: MERGEABLE`.

## Recenseamento final dos 466 cards abertos (13/12/2026, 21:50)

Cruzamento dos cards **abertos** do ledger com os arquivos tocados pelas **100 PRs abertas** no repositorio:

| Situacao | Cards |
| --- | --- |
| Abertos no ledger | **466** |
| Ja reivindicados por uma PR aberta (arquivo do card dentro de uma PR) | **108** |
| Sem nenhuma PR aberta | **358** |

Os 172 caminhos de `docs/pendencias/` tocados por PR aberta incluem cards ja fechados (que so aparecem numa PR de fechamento), por isso a coluna de reivindicados e 108: ela conta apenas os que continuam abertos.

**Consequencia para a regra de nao perder trabalho:** quem editar card deve consultar antes a lista de arquivos das PRs abertas. Card com PR aberta e **somente leitura** — foi assim que X050 (#3863), X053 (#3863), X054 (#3863/#3899/#3853) e CT052 (#3899/#3853) foram deixados intactos nesta rodada, mesmo tendo sido conferidos. Somente cards da coluna "sem PR aberta" foram editados: E70, X055 e S46 (PR #3972), DASH-025 (PR #3971).

## E91: por que o e-mail do alerta de custo nunca sai (causa raiz, producao)

Conferido em producao (projeto `tnnnlkbymytvtqngbbqh`), 13/12/2026:

- `cron.job` -> `searchbox-budget-alert`, `0 12 * * *`, `active = true`; ultimas tres execucoes (11, 12 e 13/12) com `status = succeeded`.
- `cron.job.command` = `SELECT public.searchbox_budget_alert_tick()`.
- A funcao monta o header `x-cron-secret` a partir de `vault.decrypted_secrets WHERE name = 'searchbox_alert_cron_secret'` (`supabase/migrations/20261006235031_searchbox_budget_alert_email_ledger.sql:166`).
- **Esse segredo nao existe no Vault**: `select name from vault.secrets where name ilike '%cron%'` devolve 12 linhas (`ai_jobs_...`, `gmail_cron_secret`, `talkx_cron_secret`...) e nenhuma chamada `searchbox_alert_cron_secret`.
- A edge `searchbox-budget-alert` recusa (`_shared/cron-secret-auth.ts`, `index.ts:24-26`) quando `x-cron-secret` vem nulo: falha fechado com 403. O cron "conclui com sucesso" porque o `net.http_post` e assincrono — o 403 nunca chega ao agendador.

Ou seja: o canal de app funciona, o canal de e-mail esta morto por **um segredo ausente**, nao por codigo. `CRON_SECRET` existe nas secrets da funcao (39 secrets do projeto), mas o valor nao e legivel pela API — a correcao exige gravar `searchbox_alert_cron_secret` no Vault com o mesmo valor do escopo da funcao, o que e acao de dono (rotacao de segredo), nao de codigo.

