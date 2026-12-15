# Infra, CI, Banco, Governança — revalidação 28/11/2026

Fontes lidas: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (exceto Paridade
V1/V3; placar interno do anexo soma 626 itens relevantes a esta frente: Banco Único 201, Pendências do Dono 26,
2ª leva CI/DevOps 51, 2ª leva Performance 19, 2ª leva seleção infra/segurança 18, Qualidade paralela 30, Achados
de segurança 12, Agent Tooling AT+GM 24, Plano 95% 20, LGPD 14, Backup 7, slo.md 4, Histórico de banco 200) ·
`docs/LGPD-RETENTION-POLICY.md` (checklist, 14 itens) · `docs/BACKUP-RECOVERY-STRATEGY.md` (checklist, 7 itens) ·
`docs/audits/SEGURANCA_{EDGE_FUNCTIONS,FRONTEND,RLS_CONTATOS_MENSAGENS,RLS_TAREFAS_EMAIL_LIGACOES,
DEFINER_GRANTS_STORAGE,SAIDAS_DE_INFORMACAO}_2026-10-07.md` (12 achados P0/P1 + ~40 P2/P3) ·
`docs/audits/PLANO_BANCO_UNICO_200_ETAPAS_2026-09-24.md` (200 etapas, resumido em bloco) ·
`docs/reconciliation/AGENT_TOOLING_PLAN_2026-10-03.md` (AT-001..018, 18 itens) ·
`docs/reconciliation/GRILL_ME_PLAN_REVIEW_2026-10-03.md` (GM-001..006, 6 itens; GM-001..003 já concluídos em
11/10, fora do escopo de revalidação) · `docs/audits/PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-11-26.md` (vigente,
100 etapas) · `docs/plans/PLANO_VERCEL_190_ETAPAS_2026-10-18.md` + `.execucao.md` (190 etapas) ·
`docs/audits/PLANO_AUDITORIA_500_COMMITS_200_ETAPAS_2026-10-18.md` (Z001–Z200) ·
`docs/audits/REVISAO_PLANO_MELHORIAS_2026-10-30.md` (itens desta frente) · `docs/ci/PENDENCIAS.md` ·
`PENDENCIAS.md` (raiz) · `docs/handoffs/HANDOFF_ARQUITETURA_AGENTES_2026-10-11.md` ·
`docs/adr/ADR-009-permissoes-de-rota-e-special-agent.md` · `docs/pendencias/*.md` (SL-, E09, E83, LGPD-,
TL-099, SEC-) · código: `.github/workflows/`, `scripts/`, `supabase/migrations/`, `supabase/functions/_shared/`,
`supabase/functions/external-db-bridge/`, `supabase/functions/external-db-proxy/`,
`supabase/functions/fetch-link-preview/`, `vercel.json`, `src/config/`, `src/components/inbox/chat/
MessageBubble.tsx`, `src/hooks/integrations/useTalkXTemplates.ts`, `src/components/team-chat/teamChatParts.tsx`.

Metodologia do placar: "Itens" conta linhas/IDs desta tabela (1 linha ≈ 1 item, exceto Banco Único e os 12
achados de segurança P0/P1, contados pelo nº real de etapas/achados do plano-fonte, e não pelo nº de linhas
resumidas). Estados por item seguem a tabela de Pendências e a de Fechados abaixo.

## Placar
| Plano/fonte | Itens | Concluído | Parcial | Não impl. | Bloqueado | Não verif. | Cancelado |
|---|---|---|---|---|---|---|---|
| A. GitHub Actions 100 (01/10, herdado do anexo 07) | 31 | 12 | 6 | 4 | 3 | 5 | 1 |
| B. Correções 50 / Melhorias 50 (M-E/C-E) | 13 | 2 | 5 | 0 | 4 | 2 | 0 |
| C. Dívida de lint (6 fatias) | 2 | 0 | 2 | 0 | 0 | 0 | 0 |
| D. Banco Único 201 (resumo em bloco) | 201 | 0 | 0 | 0 | 175 | 18 | 8 |
| E. Pendências do dono (SL-) e qualidade paralela | 31 | 7 | 9 | 6 | 2 | 5 | 2 |
| F. LGPD, backup, observabilidade | 8 | 1 | 2 | 3 | 1 | 1 | 0 |
| G. Achados de segurança P0/P1 de 07/10 (12) | 12 | 12 | 0 | 0 | 0 | 0 | 0 |
| G'. Achados de segurança 07/10 — demais P2/P3 (amostra, não exaustivo) | 3 | 2 | 1 | 0 | 0 | 0 | 0 |
| H. Plano GitHub Actions 26/11 (vigente) | 9 | 3 | 3 | 0 | 2 | 1 | 0 |
| I. Plano Vercel 190 (18/10) + execução | 10 | 2 | 0 | 1 | 5 | 1 | 1 |
| J. Auditoria 500 commits (Z001–Z200) | 3 | 1 | 1 | 0 | 0 | 1 | 0 |
| K. Revisão do plano de melhorias 30/10 | 6 | 3 | 1 | 0 | 0 | 2 | 0 |
| L. Pendências 12–15/11 (PENDENCIAS.md, docs/ci/PENDENCIAS.md) | 9 | 4 | 0 | 0 | 4 | 0 | 1 |
| M. Fábrica de agentes (AT-/GM-, P95, handoff 11/10, ADR-009) | 14 | 2 | 1 | 1 | 2 | 7 | 1 |
| **TOTAL** | **352** | **51** | **31** | **15** | **198** | **43** | **14** |

## Pendências (não implementadas ou parciais, bloqueadas, não verificáveis)
| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|

### A. GitHub Actions 100 (01/10) — itens herdados do anexo 07
| E83 | Alerta da suíte logada (inclui "cancelado sem alerta") | PARCIAL | D | Alerta só em falha: `.github/workflows/e2e-logado.yml:172` (`if: failure()`); `notifica-falha-main.yml:36` (`conclusion == 'failure'`); o job de recuperação admite que cancelamento "mantém o alerta aberto" mas não abre nenhum (`e2e-logado.yml:244-247`). API: 610 runs `cancelled` no histórico do workflow (último 30/10, run 41088664352) | Tratar `cancelled`/`timed_out` na main como falha: `if: failure() \|\| cancelled()` no passo da issue e incluir `cancelled` em `notifica-falha-main.yml` | P1 |
| E05 | Zero issues de alerta abertas | PARCIAL | P | `PENDENCIAS.md:255-258`: 24 de 52 issues abertas são alertas de bot já corrigidos | Fechar issues de bot resolvidas com comentário (aguarda "limpa as issues de bot") | P2 |
| E33 | Fechar alerta CodeQL #13 | NÃO VERIFICÁVEL | D | `docs/audits/PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-11-26.md:161-172` (25 alertas abertos, 17 error) | Consultar API de code scanning e fechar/corrigir #13 | P2 |
| E62 | db-migrate enxuto | NÃO VERIFICÁVEL | P | `.github/workflows/db-migrate.yml` sem mudança desde 31/08 (plano 11-26 §1.2) | Medir duração/etapas do run | P3 |
| E75 | Fonte única de toolchain | PARCIAL | P | `.github/toolchain.json` existe, mas 16 `bun-version: '…'` literais nos workflows contra 1 referência ao arquivo (ex.: `e2e-logado.yml:117`) | Ler versões de `toolchain.json` em todos os workflows | P3 |
| E81 / SL-031 | Ajuste Playwright | NÃO VERIFICÁVEL | N | — | Definir o ajuste concreto (retries/workers) e medir | P3 |
| E88 | E2E de PR só Chromium | NÃO IMPLEMENTADO | N | `ci.yml:529-534` instala chromium, firefox e webkit no E2E de PR | Restringir PR a `--project=chromium*`; navegadores extras só na main | P3 |
| E10 | SonarCloud verde | NÃO VERIFICÁVEL | B | Referências em `ci.yml:530`; status do quality gate só na API do SonarCloud | Ler o quality gate da main | P2 |
| E26 | Role `ci_readonly` | PARCIAL | B | Existe papel `zapp_agente_leitura` read-only (`docs/contexto/supabase/roles.md:25`), mas é para agentes; CI usa `SUPABASE_DB_URL`/`DESTINO_URL` (plano 11-26 §3.1) sem prova de que é read-only | Confirmar qual usuário o `DESTINO_URL` usa ou criar `ci_readonly` | P2 |
| E34 / E36 | Revisão real / conta de agentes | BLOQUEADO (dono: segunda identidade GitHub) | B | `scripts/ci/github-settings-baseline.json`: `required_approving_review_count: 0` | Criar conta de bot/segundo revisor | P2 |
| E61 | Rollback automático de edge | PARCIAL | B | Só manual: input `rollback_to_last_success` em `deploy-functions.yml:65,143-178`; nada dispara rollback sozinho após smoke vermelho | Encadear rollback ao smoke pós-deploy | P2 |
| E80 | Concurrency por SHA na main | NÃO IMPLEMENTADO | B | `ci.yml:33-35` agrupa por `ref` | Decidir e trocar grupo da main por SHA | P3 |
| E86 | Supabase local p/ suíte logada | BLOQUEADO (dono: suíte roda contra produção com fixtures) | B | `e2e-logado.yml:12-17` roda após CI da main, contra produção | Projeto/branch Supabase descartável | P2 |
| E89 | Podar GitHub Apps (inclui app "Supabase for GitHub") | BLOQUEADO (dono) | B | `PENDENCIAS.md:239-253` (app cria preview em projeto errado e pinta PRs de vermelho) | Remover o repo da instalação do app | P2 |
| E90 / SL-159 | Notificar falha da main por WhatsApp | NÃO IMPLEMENTADO | B/N | `notifica-falha-main.yml:1-5,30-40` só abre issue; grep `whatsapp\|evolution` no arquivo = 0 | Passo extra que chama edge de envio (instância PRINCIPAL) para o número do dono | P1 |
| E94 | Apagar environments órfãos | PARCIAL | B | Commit 16/10 "limpa environments E94", mas restam 9, 3 sem proteção (`PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-11-26.md:108-124`) | Apagar `copilot`/`Preview`/`Production` se sem uso, ou proteger (ver N10) | P3 |
| E100 / SL-120 | "Edge contracts" como check obrigatório | NÃO IMPLEMENTADO | B | Job existe (`ci.yml:250`), mas baseline tem só 4 checks obrigatórios (`scripts/ci/github-settings-baseline.json`, `required_status_checks`) | Adicionar `🦕 Edge contracts` aos required checks + baseline | P3 |
| E37 / E73 | Validity checks / limpeza de artifacts | NÃO VERIFICÁVEL | NV | Só na API de settings | Ler `secret_scanning_validity_checks` e retenção de artifacts | P3 |

### B. Correções 50 / Melhorias 50 (M-E / C-E)
| M-E13 | Concurrency em todos os workflows | PARCIAL | P | Sem `concurrency:`: `e2e-baselines.yml`, `notifica-falha-main.yml`, `vercel-env-cleanup.yml` (grep por arquivo) | Adicionar grupo nos 3 | P3 |
| M-E15 / C-E23 | Índices sem uso | BLOQUEADO (dono: DDL destrutivo em produção) | B | — | Lista medida + migration de DROP aprovada | P2 |
| M-E21 / C-E33 / SL-029 | PITR + teste de restore | BLOQUEADO (dono: plano Supabase) | B | `scripts/db-audit/check-runtime-config.mjs:88,120` ("backups NOT verified"); checklist vazio `docs/BACKUP-RECOVERY-STRATEGY.md:315-321` | Confirmar PITR no painel, restore em projeto descartável | P1 |
| M-E24 / C-E20 | Replay integral verde | PARCIAL | P | Required check "Replay local das migrations" ativo (baseline), mas 26 falhas "esperadas" em `scripts/db-audit/replay-known-failures.json` (eram 21 em 11/10) | Zerar a lista `esperadas` | P2 |
| M-E29 / SEC-ROT | Rotação de secrets >90 d (Evolution, service_role, senha DB, Bearer Lovable, MCP) | BLOQUEADO (dono) | B | Agravado: service_role, JWT secret e senha Postgres expostos no target preview da Vercel (`PENDENCIAS.md:203-237`) | Remover da Vercel e rotacionar as 3 chaves | P0 |
| M-E30 | Rate limit nas edges expostas | PARCIAL | P | 66 arquivos de edge citam rate limit (rg fora de `_shared`); quais públicas ainda faltam não foi apurado | Inventário edge pública × limite | P2 |
| M-E36 / SL-229 | Web Vitals reais × alvos | PARCIAL | P | Alvos em `performance-budget.json` (`web-vitals`), coleta Speed Insights (`src/lib/speed-insights.ts`); sem comparação automática | Job que lê o p75 e compara | P3 |
| M-E44 / C-E40 / SL-213 | MCPs quebrados | NÃO VERIFICÁVEL | B | Fora do repo | — | P3 |
| C-E01/02/04/06/08/09/10/41/49 | Bundle, stashes, branches locais, worktrees, MCP renomeado | NÃO VERIFICÁVEL | NV | Máquina do dono | — | P3 |
| C-E35 | Alertas operacionais (conexões, disco, backup, erro de edge) | PARCIAL | P | Conexões: `supabase/functions/connection-health-check/index.ts:229` (warroom+push+e-mail). Disco/backup/erro de edge: sem alerta (grep) | Alerta de disco/backup e de taxa de 5xx das edges | P1 |
| C-E31 | Índices faltantes com carga | BLOQUEADO | B | — | Medição com carga | P3 |

### C. Dívida de lint (6 fatias)
| F1–F5 | Mecânicas seguras, only-export-components, react-hooks, no-explicit-any, no-restricted-imports | PARCIAL | P | `scripts/ci/eslint-baseline.json` + `lint-ratchet.mjs:11`; ratchet 803→802 (`PENDENCIAS.md:89`) | Reduzir baseline por fatia | P2–P3 |
| SL-161/179/232/125/091/092 | Dívida ESLint por módulo, budget e ratchets | PARCIAL | P | idem | idem | P3 |

### D. Banco Único 201 (resumo em bloco)
| BU-Fases 0–10 (175) | Unificar ZAPP no Singu (schema `zapp`, `can_access`, carteira, cutover) | BLOQUEADO (dono: decisão de arquitetura) | B | Nenhuma migration `singu`/`schema_zapp`/`can_access` (ls `supabase/migrations`); sem schema `zapp` em `docs/contexto/supabase/schemas.md` | Decisão do dono sobre o cutover | P2 |
| BU-E09–E26 (18) | Contenção de segurança no Singu | NÃO VERIFICÁVEL | NV | Outro projeto | Ler o Singu | P2 |

### E. Pendências do dono (SL-) e qualidade paralela
| SL-003 / SL-102 | Monitor de uptime externo + SLO | NÃO IMPLEMENTADO | N | Nenhum UptimeRobot/BetterStack/healthchecks em `.github` `scripts` `supabase/functions` (grep) | Monitor externo em `/version.json` + `health` com aviso ao dono | P1 |
| SL-037 | Sentry (breadcrumbs + alerta) | NÃO IMPLEMENTADO | N | `package.json`: 0 ocorrências de sentry; `SentryIntegrationView.tsx:33,42` declara que não há SDK | Instalar SDK, DSN via `VITE_SENTRY_DSN`, alerta | P1 |
| SL-062 | `departments.whatsapp_api_key` → Vault | PARCIAL | P | Coluna ainda no catálogo (`supabase/schema-catalog.json`, 26/11); hook grava a coluna (`src/hooks/team-chat/useDepartmentManagement.ts:230`); leitura via RPC `get_department_whatsapp_api_key` | Migrar para Vault como `whatsapp_connections` (20260925190000) e apagar a coluna | P1 |
| SL-121 / 008 | Sentinel / PR size gate / notify | PARCIAL | N | Notificação existe (issue); PR size gate ausente (rg `pr-size\|changed_files` em workflows = só `db-guard.yml`) | Gate de tamanho de PR | P2 |
| SL-129 / SL-142 / SL-146 | Apps, approvals=1, CODEOWNERS | BLOQUEADO (dono: 2ª identidade) | B | `.github/CODEOWNERS` (49 linhas) existe, mas `required_approving_review_count: 0` (baseline) | Revisor obrigatório | P3 |
| SL-148 / SL-158 | Tags `v2.0.0-hostinger`, `catalog-v1.0.0` + release notes | NÃO IMPLEMENTADO | N | `git ls-remote --tags origin` sem essas tags (só `resgate/`, `edge-deploy/`, `arquivo/`) | Criar tags + release | P3 |
| TL-099 | Revogar token GitHub vazado | BLOQUEADO (dono) | B | — | Revogar no GitHub | P0 |
| SL-130 | `--update-baseline` próprio | NÃO VERIFICÁVEL | NV | — | — | P3 |
| SL-032 | approvals, audit prod bloqueante, husky, Node 24 | PARCIAL | P | Husky ok (`.husky/commit-msg`, `pre-commit`, `pre-push`), Node 24 (`.nvmrc`, `toolchain.json`); approvals 0 | Approvals (dono) e audit bloqueante | P3 |
| SL-104 | UPDATE "marcar como lido" 551 ms | NÃO VERIFICÁVEL | N | Só em `pg_stat_statements` | Medir | P2 |
| SL-105 | FCP<1,5 s, TTI<3 s, Lighthouse>90 | PARCIAL | N | Alvos em `performance-budget.json`; Lighthouse "segue sem gate" (nota do próprio arquivo) | Lighthouse CI autenticado | P3 |
| SL-115 | Concorrência 30k/100k, sort | NÃO VERIFICÁVEL | N | — | Teste de carga | P3 |
| SL-122 / SL-123 | Docs canônicos, cobertura perFile | NÃO VERIFICÁVEL | N | — | — | P3 |
| SL-137 | Prettier + ESLint Tailwind | PARCIAL | P | `.prettierrc` existe; `eslint.config.js` sem plugin tailwind (grep = 0) | Plugin tailwind | P3 |
| SL-149 | E2E fluxo de mensagens + runbook | NÃO VERIFICÁVEL | P | — | — | P2 |
| SL-226 / 093 | Service Worker / PWA | NÃO IMPLEMENTADO | B | Sem `vite-plugin-pwa`/`registerSW` em `src`/`vite.config.ts` | Decisão + plugin | P3 |
| SL-233 | Chunks >500 kB | PARCIAL | P | `performance-budget.json` `largest-chunk.maxKB: 550` | Dividir o maior chunk | P3 |
| SL-220 | `rpc_app_bootstrap` | NÃO IMPLEMENTADO | N | rg `rpc_app_bootstrap` em `src` `supabase/migrations` = 0 | RPC única de bootstrap | P3 |
| SL-221 / 099 | MCP server real read-only | NÃO IMPLEMENTADO | N | Nenhuma função `mcp*` em `supabase/functions` | — | P3 |
| SL-225 | Camada de serviços | PARCIAL | P | `src/services/` com 20 arquivos; hooks ainda chamam supabase direto | Continuar extração | P3 |
| Rascunho 2A (15) | Segurança do banco: R1 team-chat-files, `reassign_*`/`skill_based_assign` sem guarda | PARCIAL | N | team-chat-files: `20261013235908_team_chat_media_acl_r2_db_020.sql`, `20261016102054_team_chat_files_limit.sql`; `reassign_` só ganhou `search_path` (`20261011003027_funcoes_definer_pg_temp_search_path.sql`) | Guarda de papel em `reassign_*`/`skill_based_assign` | P1 |
| Rascunho 2B (11) | Segurança edge/IA (voice-design sem papel, voice_id livre, kill switch, quota fail-open) | PARCIAL | N/P | voice-design exige admin/supervisor (`elevenlabs-voice-design/index.ts:86-96`); kill switch do copilot-live (#3093, `PENDENCIAS.md:198-200`); `ai-circuit.ts:181-227` segue fail-open | Revisar os 11 um a um (voice_id, quota) | P1 |

### F. LGPD, backup, observabilidade
| LGPD-1 | Purge/anonimização por prazo | PARCIAL | N | Expurgos setoriais no catálogo: `purge_talkx_expired_data`, `purge_voice_command_logs`, `purge_qr_attempts`, `purge_old_search_events`, `purge_gmail_account_data`; `20261102012400_login_attempts_retencao_90d.sql:17`, `20261102022200_cron_historico_retencao_7d.sql:17`. Nenhuma função `anonym*` nem `anonymized_at` (`supabase/schema-catalog.json`); nada expurga contatos/mensagens após 2 anos | Decidir prazos (dono/DPO) e criar `lgpd_purge` semanal para contatos/mensagens/logs | P0 |
| LGPD-2 / L-37 | Exportação ao titular e exclusão a pedido | NÃO IMPLEMENTADO | N | `src/components/compliance/LGPDComplianceView.tsx:22-24` (exportação bloqueada), `:35-49` (pedido vira só `log_audit_event`); `gdpr_deletion_request` não é lido em nenhum outro lugar (rg) | Fila de pedidos + tela admin + execução da exclusão/anonimização + exportação do titular | P1 |
| LGPD-3 | DPO, RIPD, registro de atividades | NÃO IMPLEMENTADO | N | Checklist todo `[ ]` em `docs/LGPD-RETENTION-POLICY.md:359-376` | Nomear DPO, canal, RIPD (dono) | P1 |
| BKP-1 | PITR, backup semanal, drill, widget | BLOQUEADO (dono: plano Supabase) | N/B | `docs/BACKUP-RECOVERY-STRATEGY.md:315-321` todo `[ ]`; `check-runtime-config.mjs:88` | Ver M-E21 | P1 |
| OBS-2 | View `slo_inbound_latency_daily` | IMPLEMENTADO | S | `supabase/migrations/20261204130000_obs2_slo_inbound_latency_daily.sql` (security_invoker, RLS herdado de `conversation_sla`); leitura em `src/hooks/sla/useSLOLatency.ts` + `src/components/dashboard/sla/SLOLatencyCard.tsx` no painel de SLA | — | P3 |
| OBS-3 | Notificação de deploy automático com falha | PARCIAL | N | `notifica-falha-main.yml:15` abre issue para "Deploy Edge Functions"; nada sai do GitHub | Mesmo canal de E90 | P1 |
| OBS-1 (execução) | Alerta de desconexão do WhatsApp — cron rodando | NÃO VERIFICÁVEL | P | Código em `connection-health-check/index.ts:200-229`; `docs/contexto/supabase/cron.md` vem vazio no snapshot | Ler `cron.job` em produção | P2 |

### G. Achados de segurança P0/P1 de 07/10 (12)
| SEC-EDGE-04/08/09/10 | `listUsers` sem paginação, HTML sem escape, erro do provedor no 502 | PARCIAL | N | `supabase/functions/webauthn/index.ts:340` `listUsers()` sem página; 08/09/10 não reconferidos | Paginar ou buscar por id; conferir 08–10 | P3 |

### H. Plano GitHub Actions 26/11 (vigente)
| N01 | Required checks 4/6 | PARCIAL | — | Baseline fixa 4 (`scripts/ci/github-settings-baseline.json`, `required_status_checks`); `docs/ci/PENDENCIAS.md:23` e AGENTS.md citam 6 | Decidir 4 ou 6 e alinhar doc+baseline (Edge contracts = candidato) | P2 |
| N07 | `default_workflow_permissions: write` | PARCIAL | — | Aceito no baseline ("todo job declara as próprias permissões", `github-settings-baseline.json`); todos os jobs têm `permissions:` (varredura awk dos 26 workflows) | Trocar para `read` (perímetro → dono) | P2 |
| N09 | 25 alertas de code scanning (17 error, 10 TokenPermissionsID) | NÃO VERIFICÁVEL | — | `PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-11-26.md:161-172,210` | Ler alertas e corrigir | P1 |
| N10 | `copilot`, `Preview`, `Production` sem proteção | BLOQUEADO (dono: perímetro) | — | Plano 11-26 §3.2 | Branch policy ou apagar | P1 |
| N11 | `RESEND_API_KEY` sem dono e sem uso | BLOQUEADO (dono: apagar secret) | — | `PENDENCIAS.md:139` (secrets não usados: `VERCEL_READONLY_TOKEN`*, `E2E_*`, `RESEND_API_KEY`) | Apagar ou documentar | P3 |
| N-PIN | PinnedDependencies (5x) | PARCIAL | — | Todas as `uses:` com SHA (grep = 0 sem SHA); `bunx playwright install-deps` sem versão em `ci.yml:540`, `e2e-baselines.yml:100`, `e2e-talkx.yml:98` | Fixar `playwright@1.65.1` nos três | P3 |

### I. Plano Vercel 190 (18/10) + execução
| V043–V067 | Remover vars mortas e 7 segredos de servidor do target preview; redeploy | BLOQUEADO (dono: token com escrita) | 🔒 | `PENDENCIAS.md:203-237`; `docs/prod-readiness.md:278` (X24); `vercel-env-cleanup.yml:15,54` usa só `VERCEL_READONLY_TOKEN` | Remover no painel e rotacionar service_role/JWT/senha | P0 |
| V138 | WAF da Vercel | BLOQUEADO (dono) | 🔒 | `.execucao.md` V138 | Ativar firewall | P3 |
| V126 / 060 / 091 | CSP enforced | NÃO IMPLEMENTADO | SKIP | `vercel.json`: só `Content-Security-Policy-Report-Only` | Promover após ler relatórios | P2 |
| V170 | Ensaio de rollback do front | BLOQUEADO (dono) | 🔒 | — | Janela acordada | P3 |
| V175 / V176 | Pausar/apagar projeto legado `zapp-web` | BLOQUEADO (dono) | 🔒 | — | — | P3 |
| V167 / V186 / V187 | Notificações e-mail, Speed Insights premium, Monitoring | BLOQUEADO (dono: custo) | 🔒 | — | — | P3 |
| V004–V005, V010–V011, V072–V073, V080–V087, V116–V125, V139–V164, V171, V177–V182 (53) | Monitoramento/auditoria ao vivo | NÃO VERIFICÁVEL | ⛔ | Dependiam de token; o token de leitura agora existe (secret `VERCEL_READONLY_TOKEN`, plano 11-26 §3.1) mas ninguém reexecutou | Rodar a fase com o token | P3 |

### J. Auditoria 500 commits — Z001–Z200 (resumo em bloco)
| Z (194 etapas) | Plano de 200 etapas, "nada executado" no texto | NÃO VERIFICÁVEL | — | Só 6 IDs citados em commits desde 11/10 (`commits_desde_1011.txt`); o resto sem rastro | Reconciliar etapa a etapa ou declarar substituído pelos planos posteriores | P2 |
| Z011–Z032 (lote) / Z015p | requireAuth, timingSafeEqual, node-scripts split, test.skip | PARCIAL | — | PR #2054 (28/10), #2092 ("Z015p") | Apurar quais etapas do lote ficaram de fora | P2 |

### K. Revisão do plano de melhorias 30/10 (itens desta frente)
| REV-RL | Rate limit de IA fail-open | IMPLEMENTADO | — | Orçamento fail-closed (`_shared/ai-budget.ts:265`); contador compartilhado e cota diária agora falham FECHADO (503) em `_shared/ai-guards.ts`; circuito permanece fail-open por desenho (`_shared/ai-circuit.ts:181-227`) | Pré-filtro local segue só como atalho de burst; a decisão final exige a fonte atômica (`ai_rate_limit_hit`) e a contagem de cota — sem elas, a chamada é recusada | P0 |
| REV-EDGE | Funções edge código × runtime (82 × 85) | NÃO VERIFICÁVEL | — | `docs/contexto/supabase/edge-functions.md` (snapshot parcial) | Comparar lista viva × `supabase/functions` | P1 |
| REV-MIG | Migração operacional | NÃO VERIFICÁVEL | — | — | — | P2 |

### L. Pendências de 12–15/11 (`PENDENCIAS.md`, `docs/ci/PENDENCIAS.md`)
| PEND-MFA | 0 de 10 usuários com MFA | BLOQUEADO (dono: ativar/obrigar) | — | `PENDENCIAS.md:354-372` | Obrigar MFA para admin | P1 |
| PEND-FRT | Cadência do `front-release-targets` | BLOQUEADO (dono: decisão) | — | Ainda de hora em hora: `front-release-targets.yml:13` (`17 * * * *`) | Responder a cadência | P3 |
| PEND-SEC2 | Apagar secrets de Actions sem uso | BLOQUEADO (dono) | — | `PENDENCIAS.md:139` | — | P3 |
| CI-PEND-C | db-live-guard causa C: backup não verificado | BLOQUEADO (dono) | — | `docs/ci/PENDENCIAS.md` §2 Causa C; `check-runtime-config.mjs:120` | Ver M-E21 | P1 |

### M. Fábrica de agentes (AT/GM, P95, handoff 11/10, ADR-009)
| P95-3.1..3.4 | `hermes-tarefa-fechar` (fatos medidos, portão no fechar) | NÃO VERIFICÁVEL | NV | Fora do repo (WSL do dono) | — | P2 |
| AG-08/10 | Rotacionar Bearer Lovable; `command_allowlist`/`fail_closed` dos hooks | BLOQUEADO (dono) | B | — | — | P2 |
| CLAUDE §0 | `zapp-db-local`/`zapp-db-guard`/`zapp-verify`/`zapp-db-ler` | PARCIAL | P | No repo só `scripts/db-audit/replay-local.sh`; o resto na WSL | — | P2 |
| AT-001..007, 011, 017, 018 | Cartographer e avaliação conjunta | BLOQUEADO (adiado pelo dono) | B | `ARQUITETURA_V2_DESCOBERTAS.md:41` | — | P3 |
| GM-004..006 | Grill Me executável | NÃO VERIFICÁVEL | NV | — | — | P3 |
| AUTOMACAO_ONDAS | Motor de gatilhos (55 cartões) | NÃO VERIFICÁVEL | NV | Fora do repo | — | — |
| HO-FILA | Fila do integrador (439 "pronto" em 11/10) | NÃO VERIFICÁVEL | — | `docs/handoffs/HANDOFF_ARQUITETURA_AGENTES_2026-10-11.md:172` | Medir a fila na WSL | P2 |
| HO-OPENROUTER | Chave OpenRouter da fábrica expirava 10/11 | NÃO VERIFICÁVEL | — | `HANDOFF_ARQUITETURA_AGENTES_2026-10-11.md:173` | Conferir se foi renovada (senão a fábrica está parada) | P1 |
| HO-BLOQ | 49 cartões bloqueados antigos; `gh` inexistente no Windows | NÃO VERIFICÁVEL | — | `HANDOFF…:174-175` | — | P3 |
| ADR-009-obs | Aba `special_agent` na PermissionMatrix | NÃO IMPLEMENTADO | — | `src/components/permissions/PermissionMatrix.tsx:12-16` lista só admin/supervisor/agent | Adicionar aba (o hook já aceita, `usePermissions.ts:13`) | P3 |
| BLOCOS 3/7/8/9 (40) | Resiliência de envio, inbox, CRM, e-mail (listados no anexo 07) | NÃO VERIFICÁVEL | P/N | Produto: revalidados pelas frentes 01–04 | — | P2 |

## Fechados desde 11/10
| ID | Funcionalidade | Evidência | Commit/PR se souber |
|---|---|---|---|
| E09 / SL-006 / N03 | E2E logado verde na main | API: runs `success` de 26/11 a 28/11, último 46168775604 no HEAD `30bb871` | #2987 e posteriores |
| E13 | Settings guard sem falso alarme | `settings-guard.yml:11` diário; plano 11-26 §5 lista success na main | — |
| E22 / SL-025 | Auto-merge do PR de sync | `types-sync.yml:774-780` (`gh pr merge --auto --squash`) | — |
| E24 | Service role do próprio projeto fora dos secrets do repo | Lista de secrets (plano 11-26:106) sem `SUPABASE_SERVICE_ROLE_KEY`; workflows só usam `EXTERNAL_`/`PROMOGIFTS_` (`deploy-functions.yml:303-305`) | W74 |
| E53 | Resumo de drift em 1 linha | — | #2296 |
| E67 / SL-095 | Cache do Bun | `ci.yml:58-59` (`actions/cache`) | #2378 |
| E69 / SL-097 | Paralelizar ci.yml | unit-tests em 3 shards (`ci.yml:79`), jobs independentes | — |
| E70 / SL-026 | Job "🦕 Edge contracts" | `ci.yml:250-271` | #2297 |
| E71 / SL-098 | Pular jobs pesados em draft | `ci.yml:86,278` | — |
| E77 / SL-117 | Bump semanal de toolchain | `.github/dependabot.yml:7-10,49-52,107-110` | — |
| E87 | Quarentena E2E formal | `e2e/quarantine.js` (16/10) usado em `playwright.config.ts` | lote #1976 |
| E30 | allowed_actions + SHA pinning | Plano 11-26 §4: `selected`, `sha_pinning_required: true` | — |
| M-E04 / C-E11 / SL-135 | Remotos ≤ 25 | `git ls-remote --heads origin` = 6 | — |
| M-E07/E08 | Política de merge / `enforce_admins` | Baseline: `enforce_admins: true`, linear history, squash | — |
| SL-058 | Perfil somente-leitura no banco | `docs/contexto/supabase/roles.md:25` `zapp_agente_leitura` (`default_transaction_read_only=on`, timeouts) | — |
| SL-103 | Initial JS ≤ 300 KB | `performance-budget.json`: medido ~292–294 KB gzip (ressalva: teto subiu para 325) | — |
| SL-119 | E2E de auth na suíte logada | `e2e-logado.yml:61` (`firefox-auth`, `webkit-auth`) | — |
| SL-050 | Zod/schema no corpo do `evolution-api` | `supabase/functions/evolution-api/index.ts:53-54,135` | E45 |
| SL-184 | `docs/DB-INVENTORY.md` | Arquivo existe, fonte `schema-catalog.json` | — |
| SL-212 | `public/version.json` com Evolution antiga | `public/version.json` aponta Evolution GO Hostinger | — |
| SL-147 | `.nvmrc 20.19.0` | Substituído: `.nvmrc` = 24, `toolchain.json` node 24 | — |
| SL-124 | DB Live Guard obrigatório | Substituído: sem gatilho de PR por desenho (`docs/ci/PENDENCIAS.md` §2) | — |
| E25 | RPC de limpeza E2E | Substituído: `e2e_cleanup` criada (`20261015200000`) e removida como órfã (`20261124120000_drop_rpcs_e2e_orfas.sql`); objetivo coberto por E24 | W74 |
| SEC-RLS_TAREFAS_EMAIL_LIGACOES-01 | INSERT de histórico fora do escopo | Policies vivas amarram escopo: `docs/contexto/supabase/policies.md:69` (calls), `:138` (conversation_tasks), `:184` (deal_activities) | `20261011003023` |
| SEC-SAIDAS_DE_INFORMACAO-01 | Gate de download | `useDownloadPermission` em `ImagePreview`, `MediaPreview`, `useGmail`, `MFABackupCodes`, `SendProductDialog.tsx:184,363`; os outros 3 caminhos não baixam mais nada (grep `download` = 0). Ressalva: gate só no cliente | `20261012032331` (trigger can_download) |
| SEC-SAIDAS_DE_INFORMACAO-02 | CSV de envios do catálogo | Exportação removida: `src/components/catalog/catalogExport.ts:4-7`; `useCatalogSendHistory.ts` e `triggerCsvDownload` sem ocorrência | — |
| SEC-RLS_CONTATOS_MENSAGENS-01 | Mensagem "do cliente" forjável | `policies.md:259`: não privilegiado só insere `sender = 'agent'` | — |
| SEC-RLS_CONTATOS_MENSAGENS-02/03 | Oráculos de UUID | `require_contact_edit_permission`: erro único `contact_not_authorized` (snapshot vivo, linhas 33-40); `can_delete_contacts` filtra alcance no WHERE (linha 18) | — |
| SEC-DEFINER_GRANTS_STORAGE-01 | `media_url` autoriza mídia privada | `supabase/migrations/20261010211000_enqueue_outbound_message_media_url_scope.sql:1` | — |
| SEC-EDGE-05 | CORS `*` | `Allow-Origin: *` só em 2 testes; outro agente confirmou zappweb.app.br fechado | — |
| SEC-FRONTEND-02 | `href` sem validação | `Contact360Helpers.tsx:139-143,253` (`isSafeExternalHref`); `SidebarRow.tsx:38-54` | — |
| SEC-EDGE_FUNCTIONS-01 | `external-db-bridge`: leitura com `service_role` sem papel (P0) | `supabase/functions/external-db-bridge/index.ts:179-191,204` — resolve `is_admin_or_supervisor` e nega (fail closed) antes de qualquer operação com o client admin; checagem roda antes do allowlist de tabela | — (fix anterior a 12/10, fora do histórico local) |
| SEC-EDGE_FUNCTIONS-02 | `external-db-proxy`: leitura com `service_role` sem papel (P0) | `supabase/functions/external-db-proxy/index.ts:91-97,138-139` — comentário do próprio código registra a correção ("a checagem saiu de dentro do if (action==='update')"); `canManageExternalDb` agora exigido também na leitura | — (idem) |
| SEC-EDGE_FUNCTIONS-03 | `fetch-link-preview` exposta sem autenticação interna e sem rate limit (P1) | `supabase/functions/fetch-link-preview/index.ts:338-352` — `requireAuth` para chamada de usuário + `enforceRateLimit` por usuário (ou por IP na chamada servidor-a-servidor) | — (idem) |
| SEC-FRONTEND-01 | Chamada de edge montada com `VITE_SUPABASE_URL`/`access_token` do usuário (P1) | `src/hooks/integrations/useTalkXTemplates.ts` e `src/components/team-chat/teamChatParts.tsx` não leem mais a variável em código de produção (grep em `src/` só acha comentário e testes de regressão); teste dedicado `src/lib/__tests__/sec-fe-01-supabase-url-import-meta.test.ts` falha se ela voltar | — (idem) |
| SEC-SAIDAS_DE_INFORMACAO-03 | Figurinha recebida publicada em bucket PÚBLICO `stickers` (P0) | `src/components/inbox/chat/MessageBubble.tsx:38-45,81-104` — a cópia agora fica dentro do bucket privado `whatsapp-media` (família `PRIVATE_MEDIA_BUCKETS`) e é resolvida por URL assinada (`useResolvedStorageUrl`) em vez de `getPublicUrl` em bucket público | — (idem) |
| Y09 / Y10 / Y11 / Y12 | E2E navegação, tarefas/quadro, telefonia, busca global | `e2e/navegacao-modulos.spec.ts`, `tarefas-quadro.spec.ts`, `telefonia.spec.ts`, `busca-global-paleta.spec.ts` (12/10) nos projetos (`playwright.config.ts:64,116-117`); suíte verde | #1914+ |
| OBS-1 | Alerta de desconexão do WhatsApp (código) | `connection-health-check/index.ts:200-229` (warroom + push + e-mail) | — |
| AG-08/10 (ledger) / CI-PEND-A/B | Statements em prosa no ledger; `mcp_exec` sem search_path | DB Live Guard verde em 21/11 e 23/11 (runs 44920860863, 45124960651); `20261016170000`/`190000` | — |
| N02 | DB Live Guard recorrente | Run 45124960651 (23/11) success | — |
| N08 | "Automação local" falhando | Runs `success` na main (46167522413, 46042110279) | — |
| REV-ACL | ACL de tabelas públicas (P0) | `20261108204000_revoke_anon_select_grants_all_tables.sql` | — |
| REV-CI / REV-DEPLOY | CI principal e Deploy Edge vermelhos | CI main success 7 de 8 últimos (46167522292…); Deploy Edge success 6/6 (45752737675…) | #2407 |
| REV-DOC-EDGE | Doc de edge functions desatualizada | Gerada automaticamente: `docs/contexto/supabase/edge-functions.md` (`contexto.yml`) | — |
| PEND-P6 | 6 migrations do pacote 6 aplicadas | As 6 versões constam no ledger vivo (`docs/contexto/supabase/migrations.md`) | #3113 |
| PEND-BUNDLE | Teto de assets saturado | `performance-budget.json` total-assets 4240 (26/11) | #3418 |
| PEND-INV | `inventario-estado-semanal` × `contexto` | Inventário semanal desligado em 15/11 (plano 11-26 §1.2) | — |
| CI-PEND-DEPLOY | Confirmação do deploy-functions pós #2407 | Deploys verdes desde então | #2407 |
| CI-PEND-COPILOT | Reviewer Copilot bloqueado por firewall | Cancelado: não é required check (`docs/ci/PENDENCIAS.md` §1) | — |
| V002 / V161 / V023 | Token Vercel de leitura; deploy edge pós-CORS | Secret `VERCEL_READONLY_TOKEN` existe; deploy por merge verde | — |
| V-OK (56) | Etapas Vercel ✅ OK (diagnóstico, CORS www, ignore-build, sourcemap off, headers de cache/segurança, testes `vercel-config`) | `vercel.json` (`ignoreCommand`, 9 headers), `vite.config.ts:49`, `scripts/vercel/` | #2096 |
| V-SKIP (22) / V-DOM (24) | SKIPs da execução e etapas de domínio `zappweb.app.br` (V013–V040, V185) | Cancelado: `docs/agentes/vercel-deploy.md:10` — `zappweb.app.br` serve a V3, não este repo | — |
| Z017 / Z018 / Z020 / Z029 | gmail-oauth sem token, injeção PostgREST, stack trace, types-sync summary | Commits 12/11, 08/11 (#2794), 31/10 (#2092) | — |
| AT-008..016 | Claude-Mem/Headroom | Cancelado: rejeitados (`ARQUITETURA_V2_DESCOBERTAS.md:40`) | — |
| ADR-009 | Não portar `route_permissions`; manter `special_agent` | Decisão registrada; `route_permissions` ausente em `src`/`supabase` | — |
| N04 / N05 / N06 | Check Talk X duplicado, `patch-plano.yml`, linear history | Plano 11-26 §7 (resolvidos/consistentes) | — |

## Fachadas e promessas visíveis que não funcionam
- **Tela LGPD / Privacidade** (`/privacy`, `src/pages/ViewRouter.tsx:67`): botão "Solicitar exclusão" mostra "Um administrador irá processar em até 30 dias" (`LGPDComplianceView.tsx:49`), mas o pedido só vira linha de auditoria (`:35-36`); nenhuma fila, tela ou job lê `gdpr_deletion_request`. Prazo prometido sem processo.
- **Integração Sentry** no Hub de Integrações (`src/components/integrations/SentryIntegrationView.tsx:53`): tela de configuração de DSN; ao salvar, `toast.error('Integração real com o Sentry ainda não está disponível')` (`:42`). Honesta no aviso, mas o card no hub sugere integração existente.
- **Alerta da suíte logada**: quem confia na issue "[e2e-logado] Suíte logada quebrada na main" não é avisado quando o run é cancelado (`e2e-logado.yml:172`, `notifica-falha-main.yml:36`).
- **Notificação de falha da main / deploy**: só cria issue no GitHub (`notifica-falha-main.yml:30-40`); o dono não usa GitHub, então na prática ninguém é avisado (E90/OBS-3).
- **Backup**: o `db-live-guard` fica verde com "backups NOT verified" (`check-runtime-config.mjs:120`) — o verde do guard não prova que existe backup restaurável.
