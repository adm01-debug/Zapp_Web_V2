# 01 · Inventário do sistema e registro de cobertura

> Auditoria QA somente-leitura · Zapp Web V2 · 2026-11-22/23 UTC
> Commit auditado: `d19cc8d0` (`main`) · Banco de produção: Supabase Cloud `tnnnlkbymytvtqngbbqh`
> Toda contagem aqui foi medida nesta sessão (comando ou consulta), não copiada de documentação.

## 0. Suposições declaradas

O campo `<contexto>` do pedido veio **vazio**. O que o sistema é foi deduzido do código, do banco ao vivo e
das regras escritas pelo dono em `docs/contexto/regras/manual/regras.md` (entrevista de 2026-11-03):

1. **O que o sistema faz:** central de atendimento por WhatsApp para uma empresa de brindes promocionais
   (Promo Brindes). Recebe e envia mensagens via Evolution GO, distribui conversas entre atendentes por fila,
   aplica SLA, dispara campanhas em massa (Talk X e Multiplix), guarda contatos/CRM, faz chamadas de voz
   (SIP), usa IA para sugerir resposta, resumir e classificar, e tem chat interno de equipe.
2. **Quem usa:** 10 perfis ativos, e **só 4 são da operação real** — medido nominalmente em
   `profiles` × `user_roles` × `queue_members` × `contacts.assigned_to` em 2026-11-23:
   **`ti Promo`** e **`Teste Design`** (atendentes, 1 fila cada, ~1.730 contatos cada, enviando mensagem até
   2026-11-21), **`Admin 01`** (admin, ativo, última mensagem 2026-11-22 15:19) e **`Multiplix Compras`**
   (supervisor, 1 contato). Os outros **6 são fixtures de automação** — `E2E Teste (CI)` (supervisor, **99
   sessões, 885 mensagens, 218 contatos reais atribuídos**), `Administrador Teste` (**admin**), `Devin E2E`
   (`agent,supervisor`), `E2E Padrao`, `QA Visual`, `QA Hermes`. Pelo `AGENTS.md`, fixtures de E2E em
   produção **não podem ser apagadas**.
   Nenhum acesso de cliente final; nenhum acesso anônimo além de pedir redefinição de senha.
   **Esta contagem corrige a primeira leitura desta auditoria** ("2 admins, 3 supervisores, 6 atendentes"),
   que somava fixture com operação — o erro está registrado em A-007.
3. **Single-tenant por decisão do dono:** não existe nem deve existir isolamento por empresa. RLS significa
   **papel** (admin/supervisor/agent) e **propriedade** (atendente dono da conversa ou membro da fila).
4. **O que mais incomoda hoje** (deduzido, não informado): `docs/PRONTO_PRODUCAO.md` declara 3 fluxos
   críticos como QUEBRADO desde 2026-11-01 — conectar número, receber e enviar mensagem. **A medição desta
   sessão contradiz esse documento** (ver §7): o tráfego voltou. O documento está desatualizado há 3 semanas.

## 1. Stack, build e deploy

| item | valor | como foi medido |
|---|---|---|
| Linguagem / framework | TypeScript 5.9 + React 19.3 + Vite 8.3 | `package.json` |
| Roteador | react-router-dom 7 | `package.json` |
| Estado de servidor | @tanstack/react-query 5.107 | `package.json` |
| UI | Tailwind 3.4 + Radix/shadcn + framer-motion | `package.json` |
| Backend | Supabase (Postgres 17.6) + 93 Edge Functions Deno | `supabase/functions/`, consulta `version()` |
| Gerenciador de pacotes | **bun** (`bun install --frozen-lockfile`; `npm ci` falha) | `AGENTS.md`, instalação executada nesta sessão |
| Node | 24 | `.nvmrc`, `engines` |
| Testes | vitest 4.1 (3.223 arquivos de teste) + Playwright 1.65 (`e2e/`) | `package.json`, contexto gerado |
| Deploy front | Vercel, projeto `zapp_web_v2`, merge em `main` = produção | `vercel.json`, `docs/agentes/vercel-deploy.md` |
| Deploy edges | workflow `deploy-functions.yml` (nunca manual) | `.github/workflows/` |
| Ambientes | produção (Vercel + Supabase Cloud `tnnnlkbymytvtqngbbqh`); preview Vercel por PR; local opcional via `VITE_ZAPP_LOCAL_SUPABASE_*` | `src/config/supabase.ts`, `src/integrations/supabase/client.ts:1-20` |

**Atenção de ambiente:** `src/integrations/supabase/client.ts:14-16` fixa a URL e a ANON KEY do projeto de
produção **no código-fonte**, de propósito e documentado (a ANON KEY é pública por design; a variável
`VITE_SUPABASE_URL` é auto-injetada pelo Lovable apontando para o projeto errado). Consequência prática:
**`bun run dev` sem `VITE_ZAPP_LOCAL_SUPABASE_*` escreve em produção.**

### 1.1 Números medidos

| item | qtd | fonte |
|---|---|---|
| arquivos `.ts`/`.tsx` em `src/` | 3.858 | `find src -name '*.ts*' \| wc -l` |
| linhas de código (repo) | 1.137.670 | contexto gerado `codigo/INDEX.md` |
| rotas declaradas | 18 | `rotas.json` |
| vistas por id (menu → componente) | 55 | `rotas.json` |
| itens de menu | 61 | `rotas.json` |
| componentes | 1.063 | `componentes.json` |
| hooks | 606 | `hooks.json` |
| módulos | 149 | `modulos.json` |
| edge functions com `index.ts` | 93 | `ls supabase/functions/` |
| migrations no repo | 1.178 arquivos `.sql` / 1.150 registradas | `find`, `migrations.md` |
| tabelas em `public` (produção) | **214** | `pg_class` ao vivo |
| colunas | 2.548 | snapshot |
| policies RLS | **558** | snapshot + `pg_policies` |
| funções no banco | 510 | snapshot |
| triggers | 177 | snapshot |
| índices | 783 | snapshot |
| **cron jobs ativos (produção)** | **30** | `select count(*) from cron.job` ao vivo |
| **buckets de storage (produção)** | **9** (3 públicos) | `storage.buckets` ao vivo |
| workflows de CI | 24 | `ls .github/workflows/` |

## 2. Pontos de entrada

| tipo | entrada |
|---|---|
| Front | `index.html` → `src/main.tsx` → `src/App.tsx` → `src/routes/` |
| Navegação interna | `ViewRouter` + 55 vistas por id (o menu troca `view`, não a URL) |
| Backend HTTP | 93 edge functions em `supabase/functions/<nome>/index.ts` |
| Banco | PostgREST (schemas expostos) + 510 funções, parte chamável via RPC |
| Jobs | 30 jobs `pg_cron` que chamam edges por HTTP |
| Webhooks de entrada | `evolution-webhook`, `whatsapp-webhook`, `gmail-webhook`, `elevenlabs-webhook`, `csp-report` |

> Nota: as 11 "rotas HTTP de backend" que o contexto gerado lista apontam todas para
> `scripts/ai-context/cenarios.mjs` — são **fixtures do próprio gerador de contexto**, não rotas do sistema.
> Registrado como ruído do inventário gerado, não como superfície real.

## 3. Rotas (18) — cobertura

| rota | arquivo | protegida | cobertura |
|---|---|---|---|
| `/` | `src/pages/Index.tsx` | sim | revisado |
| `/auth` | `src/pages/Auth.tsx` | não (pública por design) | revisado |
| `/2fa` | `src/pages/TwoFactorAuth.tsx` | não | revisado |
| `/forgot-password` | `src/pages/ForgotPassword.tsx` | não (pública por design) | revisado |
| `/reset-password` | `src/pages/ResetPassword.tsx` | não | revisado |
| `/verify-email` | `src/pages/VerifyEmail.tsx` | não | revisado |
| `/auth/callback` | `src/pages/SSOCallback.tsx` | não | revisado |
| `/access-denied` | `src/pages/AccessDenied.tsx` | não | revisado |
| `/install` | `src/pages/Install.tsx` | não | revisado |
| `/admin/roles` | `src/pages/admin/RolesPage.tsx` | sim | revisado |
| `/admin/rate-limit` | `src/pages/admin/RateLimitDashboard.tsx` | sim | revisado |
| `/chat-popup/:contactId` | `src/pages/ChatPopup.tsx` | sim | revisado |
| `/queue/:id` | `src/pages/QueueDetails.tsx` | sim | revisado |
| `/queues/comparison` | `src/pages/QueuesComparison.tsx` | sim | revisado |
| `/sla` | `src/pages/SLADashboard.tsx` | sim | revisado |
| `/sla/history` | `src/pages/SLAHistory.tsx` | sim | revisado |
| `/multiplix` | redirect para `/?view=multiplix` → `src/components/multiplix/MultiplixView.tsx` | sim (pela vista) | revisado — **não está quebrada**: o "ARQUIVO NÃO RESOLVIDO" do contexto gerado é limitação do gerador, não defeito (`AppRoutes.tsx:158`, `ViewRouter.tsx:100`) |
| `/*` | `src/pages/NotFound.tsx` | não | revisado |

## 4. Camadas e registro de cobertura

Cada camada foi varrida por um agente dedicado e cada achado passou por um cético independente que releu o
código antes de o achado entrar neste relatório. O detalhe por item está em `03-ACHADOS.md`.

| camada | escopo inventariado | cobertura |
|---|---|---|
| Interface / rotas | 18 rotas, 55 vistas, 61 itens de menu, `ProtectedRoute` | revisado |
| Componentes | 1.063 componentes (órfãos, duplicados, mock/TODO, módulo de pagamentos a remover) | revisado por amostragem dirigida (órfãos e duplicados do `componentes.json`, todos confirmados no código) |
| Hooks e estado | 606 hooks, com foco nos dos fluxos críticos (chat, inbox, realtime, papéis) | revisado por amostragem dirigida + varredura total por padrão (`catch` vazio, `channel(` sem `removeChannel`) |
| Regras de negócio | regras do dono (`regras/manual/regras.md`) confrontadas com front, edge e banco | revisado |
| Edge functions — autorização | 93 funções, com foco nas 16 com `verify_jwt = false` | revisado |
| Edge functions — robustez | 93 funções, com foco nas 9 do fluxo crítico | revisado por amostragem dirigida |
| Banco — RLS | 214 tabelas, 558 policies, 37 policies `USING true`, 7 policies no papel `public` | revisado |
| Banco — integridade e performance | FKs, constraints, 783 índices, drift migrations×schema, resíduos | revisado |
| Integrações e webhooks | 13 integrações, 5 webhooks de entrada, varredura de segredos | revisado |
| Infra, deploy e CI | 24 workflows, Vercel, variáveis de ambiente, dependências | revisado |
| Transversais / segurança | IDOR por papel, escalada, injeção, upload, paginação, N+1, XSS | revisado |
| Funcionalidades incompletas | CRUDs pela metade, 19 edges sem chamador, `FEATURE_REGISTRY.md` | revisado |

### 4.1 Não coberto nesta auditoria (e por quê)

| item | motivo |
|---|---|
| **Suíte E2E Playwright (`bun run test:e2e`)** | Não executada. Exige navegador apontando para produção e **login real que grava sessão** — escreve em `user_sessions`/`login_attempts`, o que viola a regra "somente leitura" desta sessão. O estado dos runs no CI foi lido como evidência indireta. |
| **Edge functions em execução** | Nenhuma edge foi invocada. Invocar `message-delivery`, `talkx-send`, `evolution-api` escreveria em produção (mensagem, campanha, instância). Avaliadas por leitura de código (RASTREADO). |
| **Evolution GO (VPS Hostinger)** | Não inspecionada. Exigiria MCP `HOSTINGER` e acesso ao container; fora do escopo somente-leitura combinado e sem evidência local. Marcada como camada **não coberta**. |
| **Bancos externos (CRM `pgxfvjmuubtbowutlide`, Catálogo `doufsxqlfjyuvxuezpln`)** | Somente leitura por regra do repo e sem MCP carregado nesta sessão. O **contrato** usado pelo código foi revisado; o schema real do outro lado, não. |
| **Projeto Vercel (env/domínios/deploy)** | **Tentado e sem acesso.** `list_teams` devolve uma única equipe (`juca` / slug `juca1` / `team_QyN41X0q8hrqhW80AwokbFLv`) e `list_projects` nessa equipe devolve **0 projetos**. **Corrigido em 01/12/2026:** esta linha dizia que a conta conectada não era a dona do `zapp_web_v2` — estava errado. O comentário do Vercel na PR [#3526](https://github.com/adm01-debug/Zapp_Web_V2/pull/3526) mostra que o projeto (`prj_J4wb8egzz8iL1CJnSOXJDtqnbvRp`) vive **nessa mesma equipe**; com esse id, `GET /v9/projects/zapp_web_v2` e `GET /v10/projects/prj_J4wb…/env` respondem **404 not_found**. Ou seja: equipe certa, **escopo de projeto não concedido ao conector**. `vercel.json` e os workflows foram revisados; a lista real de variáveis, domínios e o estado do último deploy, não. Qualquer divergência entre `.env.example` e o painel é **hipótese**, não fato. |
| **Métricas de carga real / APM** | Sem Sentry nem Datadog acessível nesta sessão (`VITE_SENTRY_DSN` está em `.env.example` e o código nunca lê). Performance avaliada por `EXPLAIN` e leitura de código, não por medição de produção. |
| **`auth.users` (agregados)** | O papel usado pelo snapshot não tem `USAGE` em `auth` — erro registrado em `docs/contexto/supabase/errors.md`. Contagens de usuário vieram de `user_roles`/`profiles`. |

## 5. Atores, papéis e jornadas

Papéis reais: enum `app_role` = `admin`, `supervisor`, `agent` — **medido no banco em 2026-11-23: o enum tem
exatamente esses três rótulos; `special_agent` já foi removido.** As regras escritas pelo dono ainda dizem
que o rótulo existe e que há PR pendente para removê-lo — a documentação está atrasada, não o banco.

| ator | quantos (reais / fixture) | pode | jornadas principais auditadas |
|---|---|---|---|
| **visitante** (anon) | — | só `/auth`, `/forgot-password`, `/reset-password`, `/verify-email`; no banco só `INSERT` em `password_reset_requests` | J1 login, J2 recuperar senha |
| **agent** | **2 reais** / 4 fixture | o que é dele ou da fila: cria contato, envia mensagem, tarefas, agendamentos, rascunho de campanha | J3 atender conversa, J4 enviar mensagem, J5 CRUD de contato, J6 tarefas |
| **supervisor** | **1 real** / 2 fixture | tudo do agent + qualquer conversa/contato, SLA, relatórios, **dispara campanha** | J7 transferir/reatribuir, J8 disparar campanha, J9 SLA/filas |
| **admin** | **1 real** / 1 fixture | infraestrutura inteira: conexões, filas, usuários e papéis, configurações globais, exclusão em massa | J10 conectar número, J11 criar/desativar usuário e papel, J12 configuração global |

Onde este relatório diz "os 6 atendentes" ou "os 11 usuários" ao descrever alcance de um defeito, leia
**"todo perfil com aquele papel, fixtures incluídas"** — é o que o sistema autoriza. O número de pessoas de
carne e osso afetadas é o da coluna "reais".

A matriz de cenários por jornada (ator × estado do dado × entrada × condição) está em `02-CENARIOS.md`.

## 6. Regras de negócio — onde cada uma está implementada

Fonte das regras: `docs/contexto/regras/07-REGRAS-DE-NEGOCIO.md` §A (escrita pelo dono, prioridade máxima).
A coluna "onde deveria estar e não está" é o insumo das ondas 3 e 4 do plano.

| regra | implementada em | lacuna medida |
|---|---|---|
| Conversa: estados `open`/`waiting`/`resolved`/`archived` e transições | trigger FSM `20260905090000_contacts_fsm_trigger.sql` | — |
| `waiting` não pode ir direto para `archived` | banco (`20261113171300`) + front (`src/hooks/inbox/conversationArchive.ts`) | — |
| Reabertura automática mantém o atendente | trigger `trg_conversation_reopen_on_inbound` | — |
| SLA 15/30 min só em horário comercial; push/e-mail por nível | parcial: alertas de tela existem (`sla_alert_events`) | minutos padrão, pausa fora do horário, push/e-mail e regra do admin (3+ no vermelho) **não implementados** |
| Arquivamento automático aos 30 dias sem interação | **nada** | job `pg_cron` inexistente (confirmado: nenhum dos 30 jobs ativos faz isso) |
| Campanha nasce com `business_hours_only = true` | banco tem `DEFAULT false`; front usa `?? false` | divergência front/banco × decisão do dono |
| Consentimento: `revoked` nunca recebe, `unknown` recebe | `talkx_suppress_contact`, `talkx_audience_query` | — |
| Limite 500 envios/conexão/dia | `talkx-send/index.ts:513-530` + `talkx_settings` | `number_reputation.daily_limit` é coluna morta (nunca consultada) |
| LGPD: exclusão em 15 dias eliminando de verdade | **só soft-delete** (`delete_contact` faz `UPDATE … deleted_at`) | eliminação física inexistente; tela diz "excluir" |
| Pagamentos será **removido** | módulo ainda existe no front | remoção pendente |
| QR Code só admin | `get_connection_qr_code`/`get_connection_instance` usam `is_admin_or_supervisor` | supervisor ainda consegue pedir QR **e apagar a conexão** |
| Exclusão em massa de contatos só admin | `delete_contacts` autoriza por `can_edit_contact` | **qualquer atendente apaga em lote os contatos da fila dele** |
| SLA 15/30 min | `resolve_applicable_first_response_minutes` tem `COALESCE` final **5** | prazo efetivo é 5 min, não 15/30 |

## 7. Estado medido dos fluxos críticos (2026-11-22 23:42 UTC) — EXECUTADO

Comparação direta com `docs/PRONTO_PRODUCAO.md`, que é de 2026-11-01:

| # | fluxo | o documento diz | medição desta sessão |
|---|---|---|---|
| 2 | Conectar número | **QUEBRADO** (`status=disconnected`, 284 checagens em 24 h) | `status = connected`, `retry_count = 0`, última checagem 23:42:02 — **mas `health_status = degraded`** |
| 3 | Receber mensagem | **QUEBRADO** (zero desde 2026-10-07) | **54.071 mensagens de contato**, a última em **2026-11-21 16:06 UTC** |
| 4 | Enviar mensagem | **QUEBRADO** (nenhum envio real desde 2026-10-11) | **8.062 mensagens de atendente**, a última em **2026-11-22 15:19 UTC**; 8.636 mensagens nos últimos 7 dias |

Ou seja: os três fluxos marcados como quebrados **voltaram a funcionar** e ninguém atualizou o documento que
define o que é "pronto para produção". Em contrapartida, apareceram dois sinais novos que o documento não
cobre: a conexão está `connected` e `degraded` ao mesmo tempo (dois campos contando histórias diferentes) e
**1 mensagem presa em `sending`** com 11 em `failed`.

Contagens de apoio: 3.999 contatos ativos; conversas 3.990 `open` / 1 `waiting` / 8 `resolved` — isto é,
praticamente nada é encerrado, o que torna "conversa aberta" um estado sem significado operacional.

## 8. Verificações executadas nesta sessão

| verificação | comando | resultado |
|---|---|---|
| Typecheck | `npx tsc --noEmit -p tsconfig.app.json` | **passou** (exit 0, zero erros) |
| Instalação | `bun install --frozen-lockfile` | passou (exit 0) |
| Suíte unitária | `npx vitest run` | ver `03-ACHADOS.md` (registrado com a saída real) |
| Banco ao vivo | ~15 consultas `SELECT` via MCP Supabase | sem escrita; resultados citados acima |
| PRs abertas | `github_graphql` | 4 abertas (#3327, #3326, #3322, #3309); **nenhuma toca `docs/qa/`** |
