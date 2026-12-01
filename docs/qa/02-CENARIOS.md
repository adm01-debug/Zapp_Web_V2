# 02 · Matriz de cenários por jornada

> Zapp Web V2 · auditoria somente-leitura · 2026-11-22/23 UTC
> **EXECUTADO** = rodei comando/consulta/teste e vi o resultado. **RASTREADO** = segui o caminho lendo o
> código que roda, sem executar. Nenhum cenário abaixo foi marcado "testado" sem ter sido executado.
>
> Os cenários vêm do cruzamento sistemático das quatro dimensões pedidas, não de exemplos improvisados:
> **ator** (visitante · agent · supervisor · admin · usuário de outro escopo) × **estado do dado** (vazio ·
> um · muitos · no limite · inválido · duplicado · já excluído) × **entrada** (válida · vazia · enorme ·
> malformada · caracteres especiais · valor de borda) × **condição** (duplo clique · duas abas · dois
> usuários · rede caindo · sessão expirada · terceiro fora do ar · reenvio · passos fora de ordem).
>
> Para não inflar: combinações sem efeito distinto no caminho de código foram agrupadas numa linha só.
> Total: **90 cenários** — **46 EXECUTADO**, **42 RASTREADO**, **2 NÃO COBERTO**. Divergências viram
> achado em `03-ACHADOS.md`.

## Como ler a coluna Resultado

- **OK** — encontrado = esperado.
- **DIVERGE → A-nnn** — encontrado ≠ esperado; vira o achado citado.
- **NÃO COBERTO** — o ambiente desta sessão não permitia verificar sem escrever em produção.

---

## J1 · Login, sessão e papéis

| # | Ator | Estado / Entrada | Condição | Esperado | Encontrado | Modo | Resultado |
|---|---|---|---|---|---|---|---|
| 1.1 | visitante | credencial válida | normal | entra e carrega papel | `src/lib/serverLogin.ts:129` chama edge `auth-login`; papel vem de `useUserRole` | RASTREADO | OK |
| 1.2 | visitante | senha errada | reenvio repetido | bloqueio por tentativa | `consume_login_gate` + tabela `login_attempts` com retenção de 90 d (cron ativo) | EXECUTADO (cron e tabela confirmados no banco) | OK |
| 1.3 | visitante | e-mail inexistente | normal | mesma mensagem de erro (sem oráculo) | não verificado sem executar login real | NÃO COBERTO | NÃO COBERTO |
| 1.4 | agent | sessão válida, papel demora > 7 s | rede lenta | continua na tela de verificação até resolver | **`safetyForced` aos 7 s derruba `loading`; `roles` ainda é `[]` → `hasRole` falso → redireciona para `/access-denied` e grava `unauthorized_access`** | RASTREADO | **DIVERGE → A-012** |
| 1.5 | agent | papel não carrega (erro) | terceiro fora do ar | tela de erro, sem liberar conteúdo | `falhaCarregamentoPapeis` mostra "Erro ao verificar permissões" (fail closed) | RASTREADO | OK |
| 1.6 | agent | MFA pendente | normal | vai para `/2fa` | `gate === 'required'` → `<Navigate to="/2fa">` | RASTREADO | OK |
| 1.7 | agent | MFA não responde em 8 s | terceiro fora do ar | fecha o acesso | `setMfaGate(status:'error')` → tela de erro, nunca libera | RASTREADO | OK |
| 1.8 | agent | troca de usuário na mesma aba | duas sessões | permissão antiga não vaza | `useEffect` zera `hasPermission` em `[user?.id]` (BUG-8 FIX) | RASTREADO | OK |
| 1.9 | agent | sessão expirada | passos fora de ordem | volta para `/auth` | `if (!user) → Navigate '/auth'` com `state.from` | RASTREADO | OK |
| 1.10 | agent | tenta `/admin/roles` | papel errado | nega e registra uma vez | `deveRegistrarNegado` + `registroNegado` (uma vez por navegação) | RASTREADO | OK |
| 1.11 | agent | tenta mudar o próprio papel | — | recusado | `prevent_profile_privilege_escalation` + `admin_set_role` com 4 guardas (`jwt_session_required`…) | EXECUTADO (definição lida no banco) | OK |
| 1.12 | visitante | sessão órfã antiga | — | expira sozinha | crons `expire-orphan-user-sessions` e `user-sessions-expire-diario` ativos | EXECUTADO | OK |

## J2 · Recuperar senha (único caminho anônimo que escreve)

| # | Ator | Estado / Entrada | Condição | Esperado | Encontrado | Modo | Resultado |
|---|---|---|---|---|---|---|---|
| 2.1 | visitante (anon) | e-mail válido | normal | grava pedido `pending` | policy `Anon can file a password reset request` com `WITH CHECK` exigindo `status='pending'`, `reviewed_by IS NULL`, `token_expires_at IS NULL` | EXECUTADO | OK |
| 2.2 | visitante (anon) | tenta gravar já aprovado | entrada malformada | recusado | o `WITH CHECK` acima barra qualquer campo de revisão | EXECUTADO | OK |
| 2.3 | visitante (anon) | mil pedidos | reenvio em rajada | limitado | trigger `trg_rate_limit_reset` (`rate_limit_reset_requests`) | EXECUTADO | OK |
| 2.4 | visitante (anon) | tenta **ler** pedidos | — | não lê nada | `anon` só tem `INSERT` nesta tabela e nenhuma outra em `public` | EXECUTADO | OK |
| 2.5 | admin | aprova pedido | duplo clique | aprova uma vez | edge `approve-password-reset`; idempotência não verificada | RASTREADO | HIPÓTESE (ver A-024) |

## J3 · Atender conversa (inbox)

| # | Ator | Estado / Entrada | Condição | Esperado | Encontrado | Modo | Resultado |
|---|---|---|---|---|---|---|---|
| 3.1 | agent | inbox vazia | — | estado vazio explícito | `RealtimeInboxView` / `useRealtimeInbox` | RASTREADO | ver camada Interface |
| 3.2 | agent | 3.999 contatos (estado real) | muitos | lista paginada | leitura de contatos é paginada (`contact.service.ts:119-137`, `pageSize` explícito) | EXECUTADO (3.999 contatos ativos confirmados) | OK |
| 3.3 | agent | conversa de outro atendente | ator de outro escopo | não vê nem muda | `can_edit_contact(assigned_to, queue_id)` em `set_conversation_status`, `transfer_conversation`, `require_contact_edit_permission` | EXECUTADO (definições lidas no banco) | OK |
| 3.4 | supervisor | qualquer conversa | — | vê e intervém | `is_admin_or_supervisor` em ~120 funções | EXECUTADO | OK |
| 3.5 | agent + supervisor | mesma conversa | dois usuários ao mesmo tempo | o segundo é avisado, não sobrescreve | `transfer_conversation` tem compare-and-set: `p_expected_agent_id` → erro `40001` "já foi transferido por outro atendente"; `p_expect_unassigned` → "já foi assumido" | EXECUTADO | OK |
| 3.6 | agent | conversa `waiting` | — | não dá para arquivar | banco recusa com `conversation_waiting_cannot_be_archived`; front esconde a ação (`conversationArchive.ts`) | RASTREADO | OK |
| 3.7 | agent | fecha conversa já fechada | passos fora de ordem | recusado | `conversation_closure_requires_reopen` | RASTREADO | OK |
| 3.8 | sistema | cliente escreve em conversa `resolved` | reenvio | reabre com o mesmo atendente | trigger `trg_conversation_reopen_on_inbound` | RASTREADO | OK |
| 3.9 | agent | reabre conversa de outro | — | recusado | `reopen_conversation` exige perfil ativo + `is_contact_visible_to_user`, mesmo erro para inexistente e sem permissão (sem oráculo) | EXECUTADO | OK |
| 3.10 | agent | transferir para agente **e** fila ao mesmo tempo | entrada malformada | recusado | `informe exatamente um destino` (`22023`) | EXECUTADO | OK |
| 3.11 | agent | transferir contato inexistente | já excluído | mesmo erro de "sem permissão" | `Contato nao encontrado ou sem permissao` (sem oráculo) | EXECUTADO | OK |
| 3.12 | — | 3.990 conversas `open` / 8 `resolved` (estado real) | muitos | o estado distingue fila de histórico | praticamente nada é encerrado: `open` virou o estado padrão sem significado operacional; **2.015 sem alteração há mais de 30 dias** | EXECUTADO | **DIVERGE → A-026** |
| 3.13 | agent (real) | 3.999 contatos divididos entre 2 atendentes | muitos | cada um vê a própria carteira | `ti Promo` 1.729 e `Teste Design` 1.730, cada um com 1 fila ativa — a RLS funciona como desenhada | EXECUTADO | OK |
| 3.14 | fixture `E2E Teste (CI)` | papel supervisor em produção | ator inesperado | conta de teste não deveria ter privilégio de operação | 99 sessões, 885 mensagens e **218 contatos reais atribuídos** a uma fixture de CI | EXECUTADO | **DIVERGE → A-007** |

## J4 · Enviar mensagem

| # | Ator | Estado / Entrada | Condição | Esperado | Encontrado | Modo | Resultado |
|---|---|---|---|---|---|---|---|
| 4.1 | agent | texto válido | normal | grava e entrega | `outbound-message.service.ts` → RPC `enqueue_outbound_message` (12 guardas) → edge `message-delivery` | EXECUTADO (guardas contadas no banco) | OK |
| 4.2 | agent | mesmo envio | **duplo clique** | uma mensagem só | `clientMessageId` idempotente + `sendThrottle` (mín. 500 ms, rajada 5/3 s) | RASTREADO | OK |
| 4.3 | agent | mesmo envio | **duas abas** | uma mensagem só | `crossTabSendDedupe` via `BroadcastChannel` (janela 2 s), com degradação quando o canal não existe | RASTREADO | OK |
| 4.4 | agent | envio | **rede caindo no meio** | não duplica e reenvia depois | fila offline em IndexedDB (`offlineQueue.ts`), drena ao reconectar/abrir, só com `navigator.onLine !== false` | RASTREADO | OK |
| 4.5 | agent | envio com **WhatsApp caído** | terceiro fora do ar | falha com aviso claro (decisão do dono: falhar, não enfileirar) | `enqueue_outbound_message` recusa com `no_connected_whatsapp_connection`; banner em `ConnectionHealthBanner.tsx` | RASTREADO | OK |
| 4.6 | agent | envio, resposta perdida após gravar | **ambíguo** | não duplica; fica resolvível | `delivery_post_started_at` carimbado; painel `UnconfirmedMessagesPanel.tsx` + RPC `resolve_unconfirmed_message` | RASTREADO | OK |
| 4.7 | — | **1 mensagem presa em `sending` desde 2026-11-14 15:15** | estado real | varredura resolve ou alguém vê | o sweeper (`sweep_stuck_outbound_messages`, cron de 1 min) a moveu para "resolução manual" e **lá ela está há 9 dias**: o painel é **por conversa** (`useUnconfirmedMessages(contactId, groupId)`, `enabled` exige conversa), então ninguém a vê sem abrir aquela conversa exata | EXECUTADO | **DIVERGE → A-009** |
| 4.8 | — | 911 mensagens `failed` acumuladas | muitos | alguém é avisado | nenhum alerta agregado encontrado | EXECUTADO (contagem) + RASTREADO | **DIVERGE → A-009** |
| 4.9 | agent | conteúdo vazio | entrada vazia | recusado | entre as 12 guardas de `enqueue_outbound_message` | RASTREADO | OK |
| 4.10 | agent | mídia acima do limite | valor de borda | recusado | `MESSAGING_MEDIA_MAX_BYTES` nas edges | RASTREADO | OK |
| 4.11 | agent | emoji / RTL / zero-width | caracteres especiais | grava e exibe igual | não verificado (exigiria envio real) | NÃO COBERTO | NÃO COBERTO |
| 4.12 | sistema | claim do worker vence | passos fora de ordem | outro worker não entrega 2× | `claim_outbound_message` exige `service_role` (2 guardas) e usa token de claim com expiração | EXECUTADO | OK |
| 4.13 | agent | 500 envios no dia (campanha) | no limite | bloqueia no 501 | `talkx_settings.daily_limit_per_connection = 500` em `talkx-send/index.ts:513-530` | RASTREADO | OK |
| 4.14 | — | aquecimento de número | no limite | respeita `number_reputation.daily_limit` | **coluna nunca consultada** — limite inexistente na prática | RASTREADO | **DIVERGE → A-019** |

## J5 · Contatos (criar, editar, buscar, mesclar, excluir)

| # | Ator | Estado / Entrada | Condição | Esperado | Encontrado | Modo | Resultado |
|---|---|---|---|---|---|---|---|
| 5.1 | agent | contato novo válido | normal | cria | `contact.service.ts` | RASTREADO | OK |
| 5.2 | agent | telefone fora de `^[0-9]{10,15}$` | inválido | não entra em campanha nem na lista | `talkx_audience_query` + regra de visibilidade D4 | RASTREADO | OK |
| 5.3 | agent | telefone duplicado | duplicado | não cria segundo | índice único `contacts_phone_key` existe; **0 telefones duplicados** entre os 3.999 ativos | EXECUTADO | OK |
| 5.4 | agent | mesclar dois contatos | dois usuários ao mesmo tempo | atômico | `merge_contacts_atomic` com 7 guardas, 1ª = `insufficient_privilege` | EXECUTADO | OK |
| 5.5 | admin | excluir contato | — | o dado some de verdade (LGPD) | **soft-delete**: só `UPDATE contacts SET deleted_at = now()`; mensagens, mídia e `calls` permanecem | EXECUTADO (definição de `delete_contact` lida no banco) | **DIVERGE → A-004** |
| 5.6 | agent | excluir contato | ator sem direito | recusado | `delete_contact` é `SECURITY DEFINER` com 2 guardas | EXECUTADO | OK |
| 5.7 | agent | buscar com `%` / `'` / `;` | caracteres especiais | busca normal, sem injeção | `search_contacts` é `SECURITY DEFINER`; parametrizada | RASTREADO | OK |
| 5.8 | agent | busca sem filtro, 3.999 contatos | muitos | paginado | `contact.service.ts:310` usa `.limit(200)` | EXECUTADO | OK |
| 5.9 | agent | abre contato já excluído | já excluído | não encontra | filtro `deleted_at IS NULL` | RASTREADO | OK |
| 5.10 | admin | exclusão em massa | muitos | só admin | `delete_contacts` | RASTREADO | OK |
| 5.11 | agent | nome com 10 mil caracteres | entrada enorme | recusado ou truncado com aviso | limite de coluna não confirmado | RASTREADO | HIPÓTESE |

## J6 · Conexão WhatsApp (admin)

| # | Ator | Estado / Entrada | Condição | Esperado | Encontrado | Modo | Resultado |
|---|---|---|---|---|---|---|---|
| 6.1 | admin | pedir QR | normal | gera QR | `get_connection_qr_code` | RASTREADO | OK |
| 6.2 | **supervisor** | pedir QR | ator sem direito (decisão do dono: só admin) | recusado | `get_connection_qr_code` e `get_connection_instance` usam `is_admin_or_supervisor` → **supervisor consegue** | RASTREADO | **DIVERGE → A-016** |
| 6.3 | agent | ver conexões | ator sem direito | não vê | RLS de `whatsapp_connections` é admin/supervisor; por isso o atendente **também não vê o banner de saúde** | RASTREADO | **DIVERGE → A-017** |
| 6.4 | sonda | conexão cai | terceiro fora do ar | classifica e escala por nível | `connection-health-check` a cada 5 min (cron `2-57/5 * * * *` ativo, com `x-cron-secret` do vault) | EXECUTADO | OK |
| 6.5 | — | estado real agora | — | os dois campos contam a mesma história | **`status = connected` e `health_status = degraded` ao mesmo tempo**, com `health_reason = null` | EXECUTADO | **DIVERGE → A-008** |
| 6.6 | — | `degraded` por > 30 min | valor de borda | sobe para nível 1 | regra existe; a conexão está `degraded` **sem** `health_reason` preenchido, então a razão que dispara a escalada está vazia | EXECUTADO | **DIVERGE → A-008** |

## J7 · Campanhas (Talk X / Multiplix)

| # | Ator | Estado / Entrada | Condição | Esperado | Encontrado | Modo | Resultado |
|---|---|---|---|---|---|---|---|
| 7.1 | agent | disparar campanha | ator sem direito | recusado | `confirm_talkx_campaign_launch` → `talkx_confirm_launch_unauthorized` (6 guardas) | EXECUTADO | OK |
| 7.2 | supervisor | disparar | normal | pede confirmação uma vez | `useTalkXLifecycle.tsx` | RASTREADO | OK |
| 7.3 | supervisor | retomar pausada | duplo clique | um clique, sem diálogo (decisão 2026-11-13) | `request({ kind:'resume' })` sem diálogo | RASTREADO | OK |
| 7.4 | — | transição de estado inválida | passos fora de ordem | recusada | `transition_talkx_campaign` 9 guardas (1ª `service_role_required`); `transition_multiplix_dispatch` 10 guardas | EXECUTADO | OK |
| 7.5 | supervisor | campanha nova | padrão | nasce em horário comercial (`business_hours_only = true`) | **nasce `false`**: `DEFAULT false` na migration e `?? false` no formulário | RASTREADO | **DIVERGE → A-005** |
| 7.6 | — | contato `revoked` | inválido | nunca recebe | supressão por `contact_id` **e** por telefone | RASTREADO | OK |
| 7.7 | — | 100% dos contatos `unknown` | estado real | recebem (setting desligado por decisão) | `require_granted_consent = false` | RASTREADO | OK |
| 7.8 | — | disparo legado sem fila | passos fora de ordem | exige "Iniciar" com confirmação | `multiplix_dispatch_confirm_required` | RASTREADO | OK |

## J8 · Administração de usuários e papéis

| # | Ator | Estado / Entrada | Condição | Esperado | Encontrado | Modo | Resultado |
|---|---|---|---|---|---|---|---|
| 8.1 | admin | criar usuário | normal | cria | edge `create-user` | RASTREADO | ver camada Edges |
| 8.2 | agent | chamar `create-user` direto | ator sem direito | recusado | depende da checagem dentro da edge | RASTREADO | ver camada Edges |
| 8.3 | agent | `admin_set_role` para si | escalada | recusado | 4 guardas, 1ª `jwt_session_required` | EXECUTADO | OK |
| 8.4 | admin | desativar usuário | — | sessões caem | edge `revoke-auth-sessions` | RASTREADO | ver camada Edges |
| 8.5 | — | papel `special_agent` | já excluído | não existe em lugar nenhum | enum `app_role` tem só `admin`, `supervisor`, `agent` — **já removido**; são as *regras escritas* que estão atrasadas | EXECUTADO | OK (doc desatualizada → A-020) |
| 8.6 | agent | excluir 3.999 contatos em lote | muitos | só admin pode (decisão do dono) | `delete_contacts` autoriza por `can_edit_contact`, sem checar papel | EXECUTADO | **DIVERGE → A-003** |
| 8.7 | supervisor | apagar a única conexão WhatsApp | ator sem direito | só admin | policy de `whatsapp_connections` dá ALL a `is_admin_or_supervisor` | EXECUTADO | **DIVERGE → A-002** |

## J9 · Jobs, filas e integrações

| # | Ator | Estado / Entrada | Condição | Esperado | Encontrado | Modo | Resultado |
|---|---|---|---|---|---|---|---|
| 9.1 | cron | 30 jobs ativos | normal | todos com segredo | amostra lida usa `x-cron-secret` do `vault.decrypted_secrets` | EXECUTADO | OK |
| 9.2 | cron | arquivar conversa aos 30 dias | regra do dono | job existe | **nenhum dos 30 jobs faz isso** | EXECUTADO | **DIVERGE → A-022** |
| 9.3 | terceiro | webhook Evolution | entrega duplicada | não grava 2× | `verify_jwt = false` nesta edge; dedupe por `external_id` | RASTREADO | ver camada Integrações |
| 9.4 | terceiro | webhook sem assinatura | malformada | recusado | ver camada Integrações | RASTREADO | ver camada Integrações |
| 9.5 | agente de IA | lê o contexto gerado | — | contexto reflete a produção | **`storage.md` e `cron.md` dizem "_nenhum_"** enquanto a produção tem **9 buckets e 30 cron jobs** | EXECUTADO | **DIVERGE → A-001** |

## J10 · Qualidade do código entregue (verificações de repositório)

| # | Verificação | Comando | Resultado | Modo |
|---|---|---|---|---|
| 10.1 | Typecheck do app | `npx tsc --noEmit -p tsconfig.app.json` | **exit 0, zero erros** | EXECUTADO |
| 10.2 | Suíte unitária completa | `npx vitest run` | **1.987 arquivos passaram, 5 skipped; 16.816 testes passaram, 17 falhas esperadas, 41 todo; 0 falhas reais** (828 s) | EXECUTADO |
| 10.3 | Instalação limpa | `bun install --frozen-lockfile` | exit 0 | EXECUTADO |
| 10.4 | PRs abertas tocando os mesmos arquivos | `github_graphql` | 4 abertas (#3327, #3326, #3322, #3309); nenhuma toca `docs/qa/` | EXECUTADO |
| 10.5 | Tabelas com RLS desligado | `pg_class.relrowsecurity = false` em `public` | **nenhuma** | EXECUTADO |
| 10.6 | Funções `SECURITY DEFINER` sem `search_path` | `pg_proc` | **nenhuma** | EXECUTADO |
| 10.7 | Privilégios de `anon` em `public` | `role_table_grants` | só `INSERT` em `password_reset_requests` | EXECUTADO |
| 10.8 | Policies `USING true` | `pg_policies` | 37 (a maioria `service_role` ou catálogo de leitura) — detalhe em `03-ACHADOS.md` | EXECUTADO |
