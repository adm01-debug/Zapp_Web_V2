# Paridade V3 e Paridade V1/V3 — revalidação 28/11/2026

Fontes lidas:
- `docs/plans/PLANO_PARIDADE_V3_30_ETAPAS_2026-10-11.md` (30 etapas, 244 cartões de faixa) + `docs/audits/RECONCILIACAO_CARTOES_PARIDADE_V3_2026-10-11.md` (193 achados → 138 com cartão, 55 descartados; estado 11/10: 72 done, 147 todo, 3 running, 22 ready)
- `docs/adr/ADR-011-paridade-batch1-batch2.md` (PB-01..47, decisões D1–D5, batch1/2 doc 02/03)
- `docs/plans/PLANO_PARIDADE_V3_DOCS_04_A_16_2026-10-12.md` (PD-01..95)
- `docs/plans/PLANO_PARIDADE_V3_DOCS_10_A_40_2026-10-12.md` (PE-01..118)
- `docs/plans/PLANO_PARIDADE_V3_DOC_05_3A_PASSADA_2026-10-13.md` (PJ-01..44, "PJ-DOC05")
- `docs/plans/PLANO_PARIDADE_V3_DOC_11_SEGUNDA_PASSADA_2026-10-13.md` (DK-00..25, 26)
- `docs/plans/PLANO_PARIDADE_V3_DOC_16_SEGUNDA_PASSADA_2026-10-13.md` (PL-00..27, 28)
- `docs/plans/PLANO_PARIDADE_V3_DOC_26_2026-10-13.md` (HZ-00..26, 27)
- `docs/plans/PLANO_PARIDADE_V3_SEGUNDA_PASSADA_DOCS_04_05_23_2026-10-13.md` (PF-01..13, PG-01..10+01R, PH-auth-01..12, PI-01..15, PK-01..22, PJ-01..10 "PJ-SEG" = 83)
- `docs/plans/PLANO_PARIDADE_V3_HOOKS_RAIZ2_2026-10-13.md` (PM-01..47, 43 cartões)
- `docs/plans/PLANO_PARIDADE_V3_HOOKS_INBOX_PASSADA2_2026-10-13.md` (PH-inbox-01..53, 52 cartões)
- `docs/plans/PLANO_100_ETAPAS_PARIDADE_V1_V3_2026-09-01.md` (100 etapas, plano antigo) — placar herdado de `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md §3.5/3.6` (avaliação de 11/10), com deltas conferidos nesta sessão
- `docs/audits/auditoria-zapp-v3/PLANO_100.md` (13 itens, Fases 0–3 da própria V3 aposentada)
- Cruzamento com `/tmp/.../commits_desde_1011.txt` (866 commits 11/10→28/11) e grep/leitura direta em `src/`, `supabase/`

**Método (escopo real, declarado por honestidade):** este território soma ≈920 itens de cartão/etapa
distribuídos em 13 planos. Não é possível reler nem regrepar cada um nesta sessão. Fiz: (1) herdei o
estado "em 11/10" que cada doc já registra (contagem done/todo própria do plano, ou o placar do audit de
07-infra para o plano de 100 etapas); (2) verifiquei por grep/leitura direta no código de hoje uma amostra
dirigida — priorizando P0/P1 de segurança e os itens que a auditoria de 11/10 classificaria como "fachada"
— cerca de 55 itens com evidência `arquivo:linha` concreta; (3) para o resto, sem grep próprio nesta
sessão, marco **NÃO VERIFICADO (fora da amostra)** em vez de supor concluído por aparecer num título de
commit. Onde um achado tinha "cartão existente/duplicado" entre sessões (ex.: duas séries `PJ-`, duas
séries `PH-`), identifico pela origem do documento.

## Placar

| Plano/fonte | Itens | Concluído | Parcial | Não impl. | Bloqueado | Não verif. | Cancelado |
|---|---|---|---|---|---|---|---|
| 30 etapas + Reconciliação (chat inbox, 244 cartões) | 244 | 72 (11/10) + ~20 confirmados nesta sessão | ~12 confirmados | ~8 confirmados | 0 | ~132 (fora da amostra) | 55 achados descartados c/ motivo (doc) |
| ADR-011 batch1/2 (PB-01..47) | 47 | D4 (gamificação RPC revogada) | D1 (SLA 5 min fixo, sem `resolve_applicable_sla`), D5 (emoji counter) | — | D3 (migration só o dono aplica) | ~40 (fora da amostra) | D2 (SLA Resolução — decisão de não reativar) |
| DOCS_04_A_16 (PD-01..95, auth/admin/inbox-hooks/settings/contacts/connections) | 95 | ~6 confirmados (cadastro público fechado, grants anon revogados, can_download travado) | ~4 confirmados | ~3 confirmados | 0 | ~82 (fora da amostra) | 0 identificado |
| DOCS_10_A_40 (PE-01..118) | 118 | 0 confirmado diretamente nesta amostra | 0 | 0 | 0 | 118 (fora da amostra) | 0 |
| DOC_05 3ª passada (PJ-DOC05-01..44, admin/segurança operacional) | 44 | 0 confirmado | 0 | 0 | 0 | 44 (fora da amostra) | 0 |
| DOC_11 2ª passada (DK-00..25) | 26 | 0 confirmado | 0 | 0 | 0 | 26 (fora da amostra) | 0 |
| DOC_16 2ª passada (PL-00..27, conexões/dashboard) | 28 | 2 confirmados (CX0 exclusão com confirmação, PC1 pairing-code) | 1 confirmado (CX0b sem restrição clara a admin) | 1 confirmado (PC2 sem UI) | 0 | 24 (fora da amostra) | 0 |
| DOC_26 (HZ-00..26, hooks raiz S–Z) | 27 | 1 confirmado (HZ-01/HZ-02 — RLS de `security_alerts`/`passkey_credentials` restaurada) | 0 | 0 | 0 | 26 (fora da amostra) | 0 |
| 2ª passada docs 04/05/23 (PF-13, PG-11, PH-auth-12, PI-15, PK-22, PJ-SEG-10 = 83) | 83 | 1 confirmado (PI-04/PI-05 área — não aprofundado) | 0 | 2 confirmados (PK-01 auto-close ainda sem filtro de status/lote; PK-02 sem cron) | 0 | ~80 (fora da amostra) | 0 |
| HOOKS_RAIZ2 (PM-01..47) | 43 | 1 confirmado (PM-01 — `can_download` travado por trigger) | 1 confirmado (PM-01 parcial — `max_chats`/`department_id`/`session_invalidated_at` não conferidos) | 2 confirmados (ET1-3 modelos de e-mail inexistentes; RR1-2 sem executor, tela já avisa) | 0 | ~40 (fora da amostra) | 0 |
| HOOKS_INBOX_PASSADA2 (PH-inbox-01..53) | 52 | 0 confirmado | 0 | 0 | 0 | 52 (fora da amostra) | 0 |
| PLANO_100_ETAPAS_PARIDADE_V1_V3 (100, CI/infra/governança) | 100 | 2 (11/10) | 71 (11/10, 1 regressão #072) — sem sinal de mudança nos itens checados (Sentry, notify-ci, pr-size-gate, flaky-detector continuam ausentes) | 21 (11/10) | 0 | 0 (herdado — ver nota) | 6 (11/10, decisão de produto) |
| PLANO_100 auditoria-zapp-v3 (Fases 0–3, 13 itens) | 13 | Fase 0 (no sistema V3 aposentado, não no V2) | — | — | — | 12 — **esquema `zapp.*`/`evo.*`/`prospeccao.*` não existe no banco do V2** (`supabase/schema-catalog.json` usa schema `public`); plano é sobre a V3 aposentada, não sobre portar para a V2 | 0 |
| **Total** | **≈920** | **≈85** | **≈89** | **≈36** | **1** | **≈666** | **61** |

Nota sobre o plano de 100 etapas: o placar de 11/10 vem de `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md:61,158-213`. Conferi nesta sessão 6 pontos específicos (Sentry, `notify-ci-failure`/`pr-size-gate`/flaky detector, CSP enforce, bundle budget) e nenhum mudou de estado — por isso a coluna "Não verif." fica 0 em vez de 100: o que não confirmei individualmente herda o estado de 11/10 por não ter sinal de mudança nos 866 commits (nenhum título bate com Sentry/notify-ci/pr-size-gate/flaky/CODEOWNERS/MCP server).

## Pendências (não implementadas ou parciais, bloqueadas, não verificáveis)

### 30 etapas / Reconciliação — chat da inbox (confirmados nesta sessão)

| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência (arquivo:linha) | O que falta (concreto) | Prio |
|---|---|---|---|---|---|---|
| T3 | Devolver conversa à fila (botão distinto de Resolver/Encerrar/Arquivar) | NÃO IMPLEMENTADO | todo | ausente: grep `Devolver`/`return_to_queue`/`unassign_conversation` sem resultado em `src/components/inbox/chat/ChatPanelHeader.tsx`, `src/hooks/chat/*`, `src/hooks/inbox/*` | Criar o handler e o botão | P1 |
| RS1 | Resolver / Encerrar / Arquivar como 3 handlers distintos | PARCIAL | todo | `src/components/inbox/chat/ChatPanelHeader.tsx:242` (Arquivar), `:258` (Encerrar); nenhum "Resolver" separado — grep `Resolver\b` sem resultado no arquivo | Falta o terceiro handler "Resolver" (hoje só 2 de 3) | P1 |
| M3/M4/M5/M6 | Linha do tempo de tentativas por painel, detalhe técnico admin, métricas de envio (painéis dedicados) | NÃO IMPLEMENTADO | todo | ausente: grep `MessageStatusTimeline\|MessageStatusPanel\|MessageDetailsDialog\|ChatMonitoringDialog` sem resultado em `src/` | Construir os 4 painéis sobre `messageSendTimeline` (que já existe em `MessageSendHistorySheet.tsx`) | P2 |
| FF1/FF2 | Filtro de falhas persistido na URL (`useChatFilters`) | NÃO IMPLEMENTADO | todo | ausente: grep `FailureFilterBar\|MessageStatusFilterBar\|useChatFilters` sem resultado em `src/` | Criar o hook e a barra de filtro | P2 |
| TM1 | Overlay de templates com variáveis (`{{nome}}` etc. no editor, não só no envio) | PARCIAL | todo | `src/components/inbox/template-utils.ts` resolve variáveis no envio (confirmado pelo commit `#2304`); overlay dedicado (`ChatTemplatesOverlay`) ausente: grep sem resultado | Falta a tela de edição/preview de template com variáveis | P2 |
| A3 | Cache de sugestão de automação por mensagem | NÃO VERIFICADO | todo | `AutomationSuggestionsBar` renomeado para `src/components/inbox/AISuggestions.tsx` (A1/A2 confirmados por rename); não confirmei se há cache por mensagem | Conferir `AISuggestions.tsx`/hook correspondente | P2 |
| F1-F4a/F4b | Favoritar/Fixar/Responder depois/Denunciar mensagem | PARCIAL | todo | `src/components/inbox/chat/MessageActionMenuItems.tsx:123,132,137,158`; migration `supabase/migrations/20261126221500_remind_me_about_message.sql` existe no repo mas **não foi confirmado aplicada em produção**; `src/hooks/chat/useRemindMessage.ts:8` documenta isso; sem painel de "mensagens fixadas" | Aplicar a migration em produção (fluxo do dono); criar o painel de fixadas | P2 |
| RR1/RR2 (HOOKS_RAIZ2/PM) | Regras de roteamento executam de verdade | NÃO IMPLEMENTADO (honesto na tela) | todo | `src/components/omnichannel/ChannelRoutingRules.tsx:107,133-137,174` — a própria tela avisa "Regras registradas sem executor" | Construir o executor (edge/cron) que lê `routing_rules` | P1 |
| ET1/ET2/ET3 | Modelos de e-mail (`EmailTemplatesManager`) | NÃO IMPLEMENTADO | ET1 running, ET2/3 todo | ausente: nenhum componente `*EmailTemplate*` em `src/`; nenhuma migration `email_templates` em `supabase/migrations/` (só `email_signatures`) | Criar tabela, RPC e tela | P2 |
| EA1/EA2 | Assinatura de e-mail (banco + tela) | PARCIAL | ready (EA1) / todo (EA2) | `supabase/migrations/20261012115237_email_signatures.sql` existe; nenhuma tela usa (`EmailSignature` sem componente em `src/components/email`); `useMessageSignature.ts` é assinatura de **chat**, não de e-mail | Construir a tela de edição de assinatura de e-mail | P2 |
| EC1 | Cc/Cco manual e histórico citado no e-mail | NÃO IMPLEMENTADO | todo | ausente: grep `showCc\|ccField\|bccField` sem resultado em `src/components/email` | Implementar campos Cc/Cco no compositor | P2 |
| CX0b | Excluir conexão restrito a admin (não supervisor) | NÃO VERIFICADO | running | `src/components/connections/ConnectionDeleteDialog.tsx` existe com confirmação (`:65`), mas não há checagem de papel visível no próprio diálogo; a restrição pode estar no chamador — não confirmado | Conferir se o botão/diálogo só aparece para admin | P1 |
| PC1/PC2 | Conexão por código de emparelhamento | PARCIAL | ready/todo | `supabase/functions/evolution-api/index.ts:718-748` implementa a ação `pairing-code`; **sem UI**: grep `pairingCode\|Código de pareamento` sem resultado em `src/components/connections` | Adicionar o botão/fluxo na tela de Conexões | P1 |
| CS1/CS2 | Consentimento LGPD por contato | IMPLEMENTADO | `supabase/migrations/20261204140000_cs1_consentimento_historico.sql` (tabela `contact_consent_history` + gatilho de guarda gravando a decisão); leitura em `src/hooks/crm/useContactConsentHistory.ts`; aba "Consentimento" na ficha (`src/components/contacts/ContactConsentPanel.tsx`) com troca restrita a admin e trilha autor/data/origem | — | — |
| KB1 | Base de conhecimento consultável na conversa | CONCLUÍDO | ready | `src/components/inbox/KnowledgeBaseSearchPanel.tsx`, usado em `src/components/inbox/tabs/AiTab.tsx` | — | — |
| SA1-SA4 | SLA: histórico de alertas, resolver, preferências | CONCLUÍDO | done/todo | commit `#3411` (26/11) — `SLAAlertHistoryPanel`, `useSlaAlertEvents`, RPC `resolve_sla_alert`; evento gravado antes de respeitar preferência do usuário | — | — |
| WR1/WR2/TV1 | Sala de Crise agregada no banco (snapshot) | CONCLUÍDO (WR1 estendido) | done/todo | commit `#3396` (25/11) — `src/components/admin/CrisisRoom.tsx`, `src/hooks/business/useCrisisRoomMetrics.ts`, fim das 4 consultas no navegador | WR2 (histórico)/TV1 (transferências em risco) não conferidos individualmente | — |
| PM-01 | Atendente não grava no próprio perfil `can_download` | CONCLUÍDO (parcial — só esse campo confirmado) | P0 todo (13/10) | `supabase/migrations/20261012032331_profiles_can_download_trigger.sql:27-34` (trigger `prevent_can_download_escalation`) | Confirmar se `max_chats`, `department_id`, `session_invalidated_at` (citados no mesmo achado) também estão travados | P0 |
| PK-01/PK-02/PK-22 | `auto-close-conversations` com filtro de status/lote e agendamento por cron | PARCIAL/NÃO IMPLEMENTADO | P0 todo | `supabase/functions/auto-close-conversations/index.ts:139-144` ainda fecha por `contacts.updated_at` + `assigned_to not null`, **sem filtro de status da conversa, sem exclusão, sem limite de lote**; nenhum `cron.schedule` referenciando a função em `supabase/migrations/` | Adicionar filtro de status/exclusão/lote; agendar via `pg_cron` | P0 |
| HZ-01/HZ-02 | RLS de `security_alerts` (SELECT do dono) e `passkey_credentials` (sem INSERT/UPDATE do cliente) | CONCLUÍDO | P0/P1 todo (13/10) | `supabase/migrations/20261026160000_restore_rls_security_alerts_talkx_blacklist.sql`; `supabase/migrations/20261016005752_passkey_credentials_hardening.sql`, `20261016200000_revoke_passkey_anon_insert.sql`, `20261016230000_revoke_passkey_anon_excessive_grants.sql` | — | — |

### DOCS_04_A_16 (PD) — itens conferidos

| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| PD-01 (parte 1 — grants anon) | 27 tabelas legíveis por `authenticated` sem papel | CONCLUÍDO | P0 todo | commit `#2859` (12/11) "revoga 99 grants SELECT de anon em todas as tabelas públicas"; migration correspondente em `supabase/migrations/` | — | — |
| PD-01 (parte 2 — cadastro público) | `disable_signup=false` no projeto Supabase | NÃO VERIFICÁVEL | P0 todo | é configuração do painel Supabase (Authentication → Sign In), não código; testes `src/pages/__tests__/Auth.sem-cadastro.test.tsx` e `src/components/omnichannel/__tests__/cadastroSemExecutor.test.tsx` sugerem que o fluxo de cadastro foi removido do front | Confirmar no painel do Supabase (ação do dono) se "Allow new users to sign up" está desligado | P0 |

### PLANO_100_ETAPAS_PARIDADE_V1_V3 (CI/infra) — deltas conferidos nesta sessão

| ID | Funcionalidade | Estado hoje | Estado 11/10 | Evidência | O que falta | Prio |
|---|---|---|---|---|---|---|
| 031/032 | Sentry (front + edges) | NÃO IMPLEMENTADO | N (11/10) | `src/components/integrations/SentryIntegrationView.tsx:33-36` ainda diz "não existe integração real"; grep `@sentry` só acha esse componente e seu teste | Decisão do dono: integrar SaaS de erro ou manter `audit_logs` | P1 |
| 008 | PR Size Gate + Notify CI Failure (WhatsApp) | NÃO IMPLEMENTADO | N (11/10) | ausente: `.github/workflows/` sem `pr-size-gate`/`notify-ci-failure` | Implementar | P2 |
| 017 | Flaky Test Detector | NÃO IMPLEMENTADO | N (11/10) | ausente: `.github/workflows/` sem workflow de flaky | Implementar | P3 |
| 060/091 | CSP enforce (hoje Report-Only) | PARCIAL (sem mudança) | P (11/10) | `supabase/functions/_shared/validation.ts:118` ainda `Content-Security-Policy-Report-Only` | Promover a enforce | P2 |
| SL-103 | Bundle inicial ≤300 KB | PARCIAL (melhorou, teto redefinido) | N (11/10, 343 KB) | `performance-budget.json:1` — medido ~292-294 KB gzip, mas o teto foi **relaxado para 325 KB** (histórico documentado no próprio arquivo) em vez de convergir para os 300 KB do plano original | Decisão já tomada pelo dono (registrada no arquivo): teto fica 325, não 300 | P3 |

## Fechados desde 11/10

| ID | Funcionalidade | Evidência | Commit/PR se souber |
|---|---|---|---|
| SA1-SA4 (reconciliação Parte6) | SLA: histórico de alertas, resolução, preferências por usuário | `src/components/admin/...SLAAlertHistoryPanel`, RPC `resolve_sla_alert`, `record_sla_alert` | #3411 (26/11) |
| WR1 (estendido) | Sala de Crise medida por agregado no banco (`crisis_room_snapshot`), fim das 4 consultas no navegador | `src/hooks/business/useCrisisRoomMetrics.ts`, `src/components/admin/CrisisRoom.tsx` | #3396 (25/11) |
| HZ-01 | RLS de `security_alerts` restaurada (dono lê os próprios alertas) | `supabase/migrations/20261026160000_restore_rls_security_alerts_talkx_blacklist.sql` | — |
| HZ-02 | `passkey_credentials` sem INSERT/UPDATE direto do cliente | `supabase/migrations/20261016005752_passkey_credentials_hardening.sql`, `20261016200000`, `20261016230000` | — |
| PD-01 (parte grants) | 99 grants SELECT de `anon` revogados em tabelas públicas | commit `#2859` | #2859 (12/11) |
| PM-01 (parcial) | `profiles.can_download` travado por trigger dedicado contra auto-escalada | `supabase/migrations/20261012032331_profiles_can_download_trigger.sql` | — |
| PC1 | Conexão por código de emparelhamento (backend) | `supabase/functions/evolution-api/index.ts:718-748`; commit `#3290` "adiciona ação 'pairing-code'" | #3290 (19/11) |
| CX0 | Excluir conexão com confirmação (diálogo dedicado) | `src/components/connections/ConnectionDeleteDialog.tsx` | — |
| KB1 | Base de conhecimento consultável na conversa | `src/components/inbox/KnowledgeBaseSearchPanel.tsx` em `AiTab.tsx` | — |
| Kill switch IA por provedor/conexão | `IA-009 2.2/2.3` | migrations citadas no commit `#3386` | #3386 (25/11) |
| Redação de PII/segredos em logs, auditoria e telemetria | 5 pontos mascarados antes de IA | commit `#3382` | #3382 (25/11) |
| Favoritar/Fixar/Denunciar mensagem (UI) | `src/components/inbox/chat/MessageActionMenuItems.tsx` | commit `#3395` (resgate de branch órfã) | #3395 (26/11) |

## Fachadas e promessas visíveis que não funcionam

- **`auto-close-conversations` (PK-01/PK-22):** fecha "conversas inativas" olhando só `contacts.updated_at` e `assigned_to`, sem olhar o status real da conversa, sem exclusão e sem limite de lote (`supabase/functions/auto-close-conversations/index.ts:139-144`); e **não há cron agendado** chamando a função (grep por `auto-close-conversations` em `supabase/migrations/` não acha `cron.schedule`) — a edge existe mas, pelo que o código mostra, só roda quando alguém a chama manualmente/por fora do repositório.
- **Pairing code (PC1/PC2):** o backend aceita a ação `pairing-code` e devolve o código formatado (`evolution-api/index.ts:718-748`), mas não há nenhum botão ou tela em `src/components/connections` que a chame — o usuário não tem como usar.
- **Regras de roteamento (RR1/RR2):** aqui a tela é honesta — `ChannelRoutingRules.tsx:133-137` mostra o aviso "Regras registradas sem executor" — mas a funcionalidade central (rotear automaticamente) continua inexistente: a regra fica só salva, sem efeito algum na inbox.
- **Modelos de e-mail (ET1-3):** não há tabela `email_templates` nem componente em `src/`; se alguma tela de e-mail oferecer "usar modelo", seria fachada — não encontrei esse botão nesta amostra, mas não é possível garantir a ausência total sem reler `src/components/email` por completo (fora do escopo desta sessão).
- **Responder depois ("snooze" de mensagem, F3):** o menu mostra a opção e o submenu de prazos (`MessageActionMenuItems.tsx:137`), mas a RPC (`remind_me_about_message`) está só como arquivo de migration no repositório — o próprio hook documenta que "ainda NÃO está [aplicada]" (`src/hooks/chat/useRemindMessage.ts:8`). Até o dono aplicar, o clique nessa opção falha ou não faz nada em produção.
