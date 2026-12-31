# Auditoria técnica — 20 dimensões — 2026-11-28

- **Escopo:** repositório `adm01-debug/Zapp_Web_V2` (`main` @ `de83dab`), Supabase de produção `tnnnlkbymytvtqngbbqh`, GitHub Actions/alertas, Management API do Supabase (só leitura).
- **Método:** leitura do código e da branch `contexto` (snapshot gerado), consultas `SELECT` ao banco de produção, advisors do Supabase, Management API (backups, auth, rede, pooler, PostgREST, nomes de segredos), runs e alertas do GitHub. Nenhuma escrita em produção.
- **Nota geral ponderada: 6,7 / 10.**
- O roteiro original pedia "22 dimensões", mas listava 20; as 20 foram avaliadas.

> **Divulgação responsável:** este repositório é público. Um achado de exposição de dados na configuração do Auth, ainda aberto na data desta auditoria, está descrito só de forma genérica (A-01). O detalhe entra aqui depois da correção.

## 0. Inventário

| Item | Valor medido |
|---|---|
| Stack | React 19 + Vite + TypeScript + react-query + Tailwind/shadcn; Supabase Cloud (Postgres 17.6, `us-west-2`); edges Deno; front na Vercel; Evolution GO em VPS Hostinger |
| Integrações | Evolution (WhatsApp), ElevenLabs, Gmail/Google, Mapbox, CRM externo e Catálogo (Supabase externos), Resend; Bitrix24 em saída (ver §6) |
| Ambientes | Produção + previews Vercel por PR + Postgres descartável no CI. **Sem staging de banco** |
| Código | 14.997 arquivos versionados; 5.257 de código; ~974 mil linhas (inclui `src/integrations/supabase/types.ts` gerado, 16 mil linhas, e 45 MB de `analise-prs/`) |
| Banco | 216 tabelas em `public` (226 no total), 524 policies RLS em `public`, 520 funções, 178 triggers, 799 índices, 30 cron jobs ativos, 9 buckets, 1.169 migrations, 518 MB |
| Front | 21 rotas, 56 vistas, 62 itens de menu, 959 componentes, 541 hooks |
| Edges | 94 no repo; em produção há 2 a mais (`sicoob-bridge`, `sicoob-bridge-reply`) sem código no repo |
| Automação | 26 workflows do GitHub Actions; n8n com 5 referências no código (não é central) |
| Último deploy | `de83dab` em 28/11 21:09 UTC; `Front release targets (V2/V3)` verde nesse SHA (a listagem de deploys da Vercel deu 403 — confirmação indireta) |
| Produção ao vivo | Conexão WhatsApp principal `connected`; última mensagem de cliente 28/11 19:30 UTC; 11.691 mensagens em 7 dias; 11.964 execuções de cron em 24 h com 0 falhas; 10 usuários, 2 ativos nos últimos 30 dias |

**Não auditável nesta rodada:** histórico de deploys da Vercel (403), HSTS servido de fato (rede da sessão bloqueou o domínio), VPS do Evolution GO, teste real de restore.

## 1. Dimensões

### 1. Arquitetura — 6
- **Evidência:** organização por domínio (149 módulos); `supabase/functions/_shared/`; ADRs em `docs/adr/` (ADR-001 a ADR-007).
- **Gaps:** 11 ciclos de import, o maior com 8 arquivos (`src/hooks/auth/useAuth.tsx`, `src/services/realtime.service.ts` e outros); `components/layout` toca 127 tabelas; `components/inbox` tem 270 arquivos; `analise-prs/` (45 MB) versionado distorce inventário e grafo.
- **Ação:** quebrar os ciclos de auth/realtime; tirar `analise-prs/` do repo.

### 2. Autenticação — 6
- **Evidência:** login via edge `auth-login` com lockout server-side (`login_attempts.locked_until`, ADR-006); checagem de senha vazada (HIBP) ligada; rotação de refresh token ligada; JWT de 1 h; reset de senha com aprovação de admin (`approve-password-reset`); edges `revoke-auth-sessions` e `detect-new-device`; 2FA TOTP disponível (`src/hooks/auth/useMFA.ts`, verificação `aal2` em `src/components/auth/ProtectedRoute.tsx:126`) e passkeys (`passkey_credentials`).
- **Gaps:**
  - **A-01 (aberto):** a configuração de cadastro do Auth permite exposição de dados de configuração a contas não autorizadas.
  - 0 de 10 usuários com 2FA ou passkey; 2FA não é exigida para admin/supervisor.
  - Senha mínima de 6 caracteres, sem exigir letras e números.
  - Sem captcha.
  - Sem expiração de sessão por inatividade.
  - SMTP padrão do Supabase (limite de 2 e-mails/h): convite e reset de senha falham acima disso.
- **Ação:** corrigir A-01; senha ≥ 10 com letras e números; timeout de inatividade; 2FA obrigatória para admin/supervisor; SMTP próprio.

### 3. Autorização — 8
- **Evidência:** RLS ligada em 216/216 tabelas de `public`; nenhuma policy `true` para `anon`; enum `app_role` (admin/supervisor/agent); só admin gerencia `user_roles`, com trigger `audit_user_role_changes`; as 434 funções `SECURITY DEFINER` têm `search_path` fixo; 92 testes SQL em `supabase/tests/`.
- **Gaps:** 199 funções `SECURITY DEFINER` executáveis por `authenticated` (advisor do Supabase) — cada uma precisa validar o chamador e isso não está provado por teste em todas; 28 policies de `SELECT` com `true` para `authenticated` (maioria configuração; revisar `whatsapp_groups`, `number_reputation`, `playbooks`, `whatsapp_templates`).

### 4. Banco de dados — 7
- **Evidência:** 303 FKs, 263 CHECKs, 0 colunas `timestamp` sem fuso, 0 valores monetários em float; ledger de migrations, `db-guard`/`db-live-guard`; replay das migrations é check obrigatório; pooler em modo transação; SSL obrigatório.
- **Gaps:**
  - Resíduos: schema `_bkp_261023` (9 tabelas) e tabelas `_rb_message_reactions_*`, `_zapp_fn_before` (sem PK), `_zapp_mig133_log`.
  - 2 FKs sem índice (`city_whitelist.created_by`, `conversation_tasks.message_id`).
  - ~45 policies com `auth.uid()` sem `(select …)`, reavaliadas linha a linha (`docs/contexto/supabase/lints.md`).
  - 2 funções com `search_path` mutável (`ai_provider_secret_name_is_safe`, `ai_provider_endpoint_is_safe`).
  - Restrição de rede do banco não configurada.

### 5. CI/CD — 8
- **Evidência:** `ci.yml` com catraca de typecheck e lint, unit em 3 shards, build com orçamento de bundle e varredura de segredos no bundle, `audit-prod`, actionlint, zizmor, E2E e mutação; CodeQL, Scorecard, dependency-review; branch protection `strict` + squash only; deploy de edges por `deploy-functions.yml`; `notifica-falha-main.yml`.
- **Gaps:**
  - `DB Guard (offline)` vermelho na `main` em `de83dab` ([run 46190108938](https://github.com/adm01-debug/Zapp_Web_V2/actions/runs/46190108938)). É falso positivo: `scripts/db-audit/talkx-ai-requests-trail.test.mjs:104` considera o Postgres pronto durante o boot provisório do container, e o servidor reinicia em seguida (`connection to server on socket … failed`).
  - 15 alertas do Scorecard (10 altos `TokenPermissionsID`, 5 `PinnedDependenciesID`); `default_workflow_permissions=write`.
  - 0 revisões obrigatórias (decisão do ADR-004, mantenedor solo).

### 6. Integridade de dados — 7
- **Evidência:** 21 índices únicos de idempotência; outbox (`crm_sync_outbox`, `ai_usage_outbox`); 12 triggers de auditoria; `audit_logs` (~89 mil linhas); `contact_deletion_audit`.
- **Gaps:** só 1 coluna de versão no banco inteiro (sem proteção contra edição simultânea); só 1 coluna `deleted_at` (sem política clara de soft delete); validação de entrada no front quase sem schema (ver §19).

### 7. Documentação — 7
- **Evidência:** `AGENTS.md`, `docs/agentes/`, 14 runbooks em `docs/runbooks/`, `docs/INCIDENT-RUNBOOK.md`, ADRs, contexto gerado a cada 10 min (branch `contexto`).
- **Gaps:** `docs/PRONTO_PRODUCAO.md` (estado de 2026-11-01) marca conectar/receber/enviar como **QUEBRADO**, mas em 28/11 a produção está conectada e trafegando; 3.989 arquivos `.md` (1.093 só em `docs/pendencias`); `CHANGELOG.md` parado em `[Unreleased]`.

### 8. Infraestrutura / DevOps — 6
- **Evidência:** Vercel e Supabase gerenciados (SSL e CDN da plataforma); baselines com guarda para settings do GitHub e env da Vercel; projeto Supabase `ACTIVE_HEALTHY`.
- **Gaps:** sem IaC para Supabase/Vercel/VPS; sem staging de banco; **backup só diário** (8 cópias, última `COMPLETED` em 28/11 11:51 UTC) e **PITR desligado** — uma pane pode perder até ~24 h de mensagens; DR documentado (`docs/BACKUP-RECOVERY-STRATEGY.md`) sem evidência de restore testado.

### 9. Logging / monitoring — 6
- **Evidência:** request-id nas edges (`supabase/functions/_shared/observability.ts`); captura de erro do front (`src/main.tsx:28`, `reportClientError`); Web Vitals + Speed Insights; edges `health`, `status`, `metrics`; cron `connection-health-check`.
- **Gaps:** sem monitor externo de disponibilidade (o próprio `docs/runbooks/slo.md` registra); sem error tracking centralizado; 505 `console.log` no código.

### 10. Observabilidade — 5
- **Evidência:** SLOs escritos (`docs/runbooks/slo.md`); 16 feature flags.
- **Gaps:** sem tracing ponta a ponta (front → edge → Evolution → banco); sem métricas por endpoint (taxa, erro, latência); SLOs sem medição real.

### 11. Lógica de negócio — 7
- **Evidência:** máquina de estados (ADR-005); enums explícitos do Multiplix (`multiplix_dispatch_status`, `multiplix_item_status`…); regras geradas em `docs/contexto/regras/` (branch `contexto`); testes SQL de SLA.
- **Gaps:** regras espalhadas em 541 hooks, 135 sem teste.

### 12. Manutenibilidade — 5
- **Evidência:** 116 arquivos com mais de 500 linhas; 43 componentes órfãos; 42 nomes de componente duplicados; 32 edges sem chamador no código; 397 `any` no front e 258 nas edges; 93 erros de tipo aceitos em `scripts/ci/typecheck-baseline.json`.

### 13. Operacionalidade — 6
- **Evidência:** deploy automático; rollback instantâneo da Vercel; runbooks; reconexão automática do WhatsApp.
- **Gaps:** migrations só para frente; sem "chave de desligar" documentada por integração.

### 14. Performance — 7
- **Evidência:** 34 pontos de lazy loading; `performance-budget.json` com catraca; metas de Web Vitals.
- **Gaps:** JS inicial ~294 KB gzip (meta do roteiro: 250 KB); `total-assets` saturado (4.240 KB, ~1% de folga); policies RLS lentas (§4).

### 15. Qualidade de código — 7
- **Evidência:** ESLint + Prettier; husky (`commit-msg`, `pre-commit` com lint-ratchet, `pre-push` com typecheck-ratchet); Conventional Commits imposto; template de PR.
- **Gaps:** `@typescript-eslint/no-unused-vars` desligado (`eslint.config.js:35`); 505 `console.log`; 54 TODOs.

### 16. Segurança — 7
- **Evidência:** CORS por allowlist (`supabase/functions/_shared/cors-origins.ts`); webhooks com verificação de assinatura; rate limit em `auth-login`, `crm-integration`, `csp-report`, `talkx-link`; `public-api` desativada (410); 0 alertas abertos do Dependabot e de secret scanning; `X-Frame-Options: DENY`, `nosniff`, `Permissions-Policy` (`vercel.json`).
- **Gaps:**
  - A-01 (ver §2).
  - Edges `sicoob-bridge` e `sicoob-bridge-reply` ativas em produção desde set/2026 **sem código no repo**.
  - CSP só em `Report-Only` e com `unsafe-inline` (`vercel.json:50`).
  - 1 alerta alto do CodeQL (`js/incomplete-sanitization` em `scripts/ci/ci-local-lib.mjs:752`).
  - HSTS não verificado; sem pen test com evidência.

### 17. Testes — 7
- **Evidência:** 2.579 unit, 116 de contrato, 76 E2E, 92 SQL; teste de mutação (`mutation-mapa`).
- **Gaps:** piso global de cobertura de 36% das linhas (`vitest.config.ts:39`); 135 hooks sem teste; 1 teste instável confirmado (§5).

### 18. Tipagem — 6
- **Evidência:** `noImplicitAny` com baseline 0; `strictNullChecks` ligado no app; tipos do banco gerados por `types-sync.yml`.
- **Gaps:** `"strict": false` (`tsconfig.app.json:28`); 655 `any` (front + edges); 93 erros de tipo aceitos; 6 tabelas com drift entre migration e tipos gerados.

### 19. Validação — 6
- **Evidência:** Zod em ~20 arquivos das edges; 263 CHECKs no banco; DOMPurify; `src/lib/cnpjUtils.ts`.
- **Gaps:** Zod em 1 arquivo do front; sem schema compartilhado entre front e edges.

### 20. Operações (processos) — 8
- **Evidência:** fluxo Git documentado e imposto (AGENTS.md, `docs/agentes/github-ci.md`, hooks, CI); `branch-hygiene-audit.yml`; `inventario-estado-semanal.yml`; dependency-review.
- **Gaps:** revisão humana zerada por decisão (ADR-004); sem release notes.

## 2. Scorecard

| # | Dimensão | Nota | Peso | Gap principal |
|---|---|---|---|---|
| 16 | Segurança | 7 | ×3 | A-01; edges sem código no repo; CSP só report |
| 2 | Autenticação | 6 | ×3 | A-01; 0/10 com 2FA; senha mínima 6; sem timeout |
| 3 | Autorização | 8 | ×3 | 199 funções `SECURITY DEFINER` para `authenticated` |
| 6 | Integridade de dados | 7 | ×3 | Sem proteção contra edição simultânea |
| 4 | Banco de dados | 7 | ×2 | Resíduos de backup; policies lentas |
| 18 | Tipagem | 6 | ×2 | `strict` off; 655 `any` |
| 19 | Validação | 6 | ×2 | Zod quase ausente no front |
| 17 | Testes | 7 | ×2 | Piso de cobertura 36%; 1 flaky |
| 1 | Arquitetura | 6 | ×2 | 11 ciclos; módulos-deus |
| 5 | CI/CD | 8 | ×1 | DB Guard vermelho (falso positivo) |
| 7 | Documentação | 7 | ×1 | `PRONTO_PRODUCAO.md` desatualizado |
| 8 | Infraestrutura | 6 | ×1 | PITR off; sem staging; sem IaC |
| 9 | Logging / monitoring | 6 | ×1 | Sem monitor externo |
| 10 | Observabilidade | 5 | ×1 | Sem tracing |
| 11 | Lógica de negócio | 7 | ×1 | Regras espalhadas em hooks |
| 12 | Manutenibilidade | 5 | ×1 | Órfãos, resíduos, dívida de tipos |
| 13 | Operacionalidade | 6 | ×1 | Sem chave de desligar |
| 14 | Performance | 7 | ×1 | JS inicial 294 KB; orçamento saturado |
| 15 | Qualidade de código | 7 | ×1 | 505 `console.log` |
| 20 | Operações | 8 | ×1 | Sem release notes |
| | **Nota geral ponderada** | **6,7** | | 220 pontos ÷ peso 33 |

## 3. Top 10 ações por ROI

| # | Ação | Impacto | Esforço | Observação |
|---|---|---|---|---|
| 1 | Corrigir A-01 (configuração de cadastro do Auth) | Alto | Baixo | Config do Auth, reversível |
| 2 | Versionar ou desligar `sicoob-bridge` e `sicoob-bridge-reply` | Alto | Baixo | Código em produção sem fonte |
| 3 | Senha ≥ 10 com letras e números + timeout de inatividade | Alto | Baixo | Config do Auth |
| 4 | 2FA obrigatória para admin/supervisor | Alto | Médio | Recurso já existe |
| 5 | Corrigir o flaky do DB Guard (readiness do Postgres) | Médio | Baixo | `talkx-ai-requests-trail.test.mjs` |
| 6 | Atualizar `docs/PRONTO_PRODUCAO.md` | Médio | Baixo | Doc contradiz a produção |
| 7 | Ligar PITR | Alto | Baixo | Custo extra (decisão do dono) |
| 8 | Monitor externo de 1 min + error tracking | Alto | Médio | Possível custo de ferramenta |
| 9 | CSP de `Report-Only` para enforce | Alto | Médio | Ler os relatórios de `csp-report` antes |
| 10 | Policies `auth.uid()` em subselect + 2 índices de FK | Médio | Baixo | Migration (aprovação do dono) |

Também na fila: permissões dos workflows (`write` → `read`) e pins (Scorecard); remover resíduos do banco e `analise-prs/` (destrutivo — aprovação do dono); zerar os 93 erros de tipo e ligar `strict` por pasta; subir o piso de cobertura.

## 4. Roadmap

| Onda | Itens | Nota esperada |
|---|---|---|
| Quick wins (1–3 dias) | 1, 2, 3, 5, 6, 10 + permissões do Scorecard | ~7,3 |
| Sprint 1 (1–2 semanas) | 4, 7, 8, 9 + versionamento otimista em conversas/contatos | ~7,9 |
| Sprint 2 (2–4 semanas) | Tipagem estrita por pasta, Zod nos formulários, quebrar ciclos de auth/realtime, staging de banco | ~8,5 |
| Contínuo | Tracing, SLOs medidos, pen test, limpeza de órfãos | — |

## 5. Conclusão

Sistema maduro onde mais importa: RLS em 100% das tabelas, funções privilegiadas com `search_path` fixo, constraints fortes no banco e um CI acima do padrão. A produção está estável. A nota é segurada por dívida acumulada (tipagem permissiva, resíduos de resgates no repo e no banco, documentação de estado que contradiz a realidade) e por riscos concretos e baratos de fechar: configuração do Auth, código em produção sem fonte versionada, ninguém com 2FA e backup sem PITR.

## 6. Bitrix24

O dono decidiu tirar o Bitrix24 do ecossistema (28/11). Os gaps específicos de Bitrix (webhook com token em vez de OAuth) deixam de ser melhoria e viram dívida de remoção.

Na data desta auditoria, nenhum segredo `BITRIX_*` está configurado nas edges de produção. Portanto a edge `bitrix-api` não consegue falar com o Bitrix hoje. O mapeamento completo de dependências (telefonia, atribuição de receita do Talk X, Contact 360) e o plano de remoção ficam em documento próprio.
