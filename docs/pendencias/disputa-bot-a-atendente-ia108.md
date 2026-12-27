# IA-108 — Disputa bot × atendente

- **Estado**: RESOLVIDO (18/12/2026) — os três caminhos humanos registram posse (trigger, envio pelo inbox e eco do aparelho)
- **Reverificado (09/12/2026)**: lease de posse entregue e aplicado (`supabase/migrations/20261129160000_ia108_lease_de_posse_bot_atendente.sql`, `20261129161000`, `20261129162000`, `20261204150000`); `supabase/functions/chatbot-l1/index.ts:158-166` consulta `conversation_owner` (fail-closed) e `src/components/inbox/chat/ChatPanelHeader.tsx:328,338,354` expõe Assumir/Devolver/Pausar o robô. "NÃO IMPLEMENTADO" e "migrations não aplicadas" abaixo estão desatualizados.
  Furo: a posse só nasce de ação explícita (assumir, transferir, "Pausar o robô"); humano que responde sem assumir, em conversa sem `assigned_to`, não pausa o bot (`supabase/functions/_shared/evolution-webhook-messages.ts:885` só barra por `assigned_to`; `docs/audits/funcionalidades-pendentes-2026-11-28/03-ia.md:104`). Coberto por três PRs consolidadas em 18/12 (#4075 gatilho + posse no envio do inbox, #3840 posse pelo eco do aparelho, #4010 gatilho em `messages`); guards `scripts/ci/bot-pausa-humano.unit.mjs` e `supabase/functions/_shared/__tests__/ia108c-posse-pelo-aparelho.test.ts`.
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Disputa bot × atendente.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Pausa do bot após intervenção humana
- **Existe hoje** (evidência da auditoria): Nada — **desatualizado**: lease entregue em 29/11 (`20261129160000`), aplicado em produção; RPCs `hold_conversation`, `hold_conversation_from_device`, `register_conversation_ownership`, `release_conversation_ownership` conferidas por consulta ao banco em 12/12/2026; UI em `src/components/inbox/chat/ChatPanelHeader.tsx:119` via `useConversationHold` e `src/components/inbox/chat/ChatPanelHeader.tsx:328,338,354`.
- **Falta**: nada no lease. O furo do humano que responde sem assumir está em PR aberta (`20261209181000_bot_pausa_quando_humano_responde.sql`, PR #3880) — não é código faltando na `main` por decisão, é migration aguardando merge.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Bot responde conversa já assumida

## Dependências

Nenhuma registrada.

## Critério de aceite

- Pausa do bot após intervenção humana
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## O que foi feito (29/11/2026)

**Causa raiz.** O `chatbot-l1` escolhia o flow pela conexão e respondia, sem
nunca perguntar se um humano já estava atendendo. Nada registrava quem
respondia: `contacts.assigned_to` mudava, mas o bot não lia isso.

**Banco.** `conversation_ownership` (PK `contact_id + whatsapp_connection_id`,
`owner_kind in ('agent','bot')`, `held_until`) e as RPCs `conversation_owner`,
`register_conversation_ownership`, `hold_conversation`,
`release_conversation_ownership`. Posse vencida = livre (sem rotina de faxina).
Sem policy de INSERT/UPDATE/DELETE para `authenticated`: posse não se forja.

> **Superada (2026-12-09)**: a tela usa `hold_conversation(contato, minutos)` (`src/hooks/inbox/useConversationHold.ts`),
> que deriva a conexão de `contacts.whatsapp_connection_id`. `register_conversation_ownership` recebe a conexão do
> chamador, continua no banco (sem chamador em `src/`, `supabase/functions/` ou outra função) e não é a porta de
> assunção a usar.

**As três portas de assunção passaram a registrar posse** — nenhuma mudou de
assinatura, retorno, permissão ou validação:

| Porta | Onde | Efeito |
|---|---|---|
| `transfer_conversation` | chat, lista, lote, handoff | destino atendente → posse 30 min; destino fila → libera |
| `assume_conversation` | "Assumir conversa" | posse 30 min |
| `return_conversation_to_queue` | "Devolver à fila" | libera (o bot volta) |

**Bot.** `chatbot-l1` consulta a posse antes de gerar resposta, **fail-closed**:
sem saber quem responde, ele não fala. Dono `agent` → `human_took_over`.
Erro na consulta → `ownership_unavailable`.

**UI.** `assume_conversation` e `return_conversation_to_queue` existiam no banco
desde 20261011094027 (autorização por fila, auditoria em `audit_logs`,
compare-and-set) e **nenhuma tela as chamava** — o único jeito de pegar uma
conversa era transferi-la para si. Agora o menu do cabeçalho do chat mostra
"Assumir conversa" (quando não é minha) e "Devolver à fila" (quando é minha),
com estado de espera e erro preso no menu.

### Evidência

| Verificação | Resultado |
|---|---|
| Cadeia de migrations em Postgres 16 (20261011094027 → 160000 → 161000 → 162000), aplicada e reaplicada | OK, idempotente |
| Assinaturas após a cadeia | únicas — sem colisão de `assume_conversation` |
| Assumir → posse | `agent` + `assigned_to` preenchido + evento `assumed` |
| Devolver à fila → posse | `null` + `assigned_to` `null` + evento `conversation_returned_to_queue` |
| Transferir para atendente / para fila | `agent` / `null` |
| Compare-and-set da transferência | 40001 preservado |
| Conversa arquivada ao assumir | recusada (`conversation_not_active`) |
| Sem login / `p_minutes` fora de 1..720 | 42501 / 22023 |
| `deno test` do `chatbot-l1` | **12/12** |
| Testes de `ChatPanelHeader` (assumir/devolver) | **7/7** |
| Suíte `src/components/inbox` + `src/hooks/chat` + `src/hooks/inbox` | **3434 passaram, 0 falhas** |
| `tsc --noEmit -p tsconfig.app.json` | limpo |
| `lint-ratchet` | 0 dívida nova |

### Não verificado

- Migrations **não aplicadas em produção** — aguarda o merge da PR.
- `assume_conversation` exige que quem chama pertença à fila do contato
  (`queue_members`). Num contato sem fila, "Assumir" fica indisponível na
  prática — é o contrato original da RPC, preservado de propósito.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL (reverificado em 09/12/2026)
<!-- origem 3844 --> - **Existe hoje** (evidência da auditoria): Nada
<!-- origem 3844 --> - **Falta**: Lease de posse
<!-- origem 3970 --> - **Em andamento**: PR #3840 + PR #3883 + PR #3947 (trata deste item; conferir o estado antes de refazer)
<!-- origem 4080 -->   Furo: a posse só nasce de ação explícita (assumir, transferir, "Pausar o robô"); humano que responde sem assumir, em conversa sem `assigned_to`, não pausa o bot (`supabase/functions/_shared/evolution-webhook-messages.ts:885` só barra por `assigned_to`; `docs/audits/funcionalidades-pendentes-2026-11-28/03-ia.md:104`). Coberto pelas PRs abertas #3900 (“fix(ia): bot pausa quando atendente responde conversa sem posse”) e #3896 (mesmo fix, segunda tentativa); ambas MERGEABLE e BLOCKED por CI herdada em 13/12/2026 — não abrir outra por cima. Testes não reexecutados.
## Implementado (12/12/2026) — posse pelo eco do aparelho

**Causa raiz do furo registrado acima.** `handleOutgoingWhatsAppMessage`
(`supabase/functions/_shared/evolution-webhook-messages.ts`) tratava o eco FROM_ME de
mensagem digitada no aparelho como mensagem comum do atendente: gravava em `messages` e
parava. Nada registrava a posse, então `chatbot-l1` (que só lê
`conversation_owner`, linha 158) continuava respondendo. O guard `if (params.assignedTo) return;`
do `triggerChatbotL1IfNeeded` não cobre o caso porque a conversa **não tem** atendente atribuído.

**Correção.** A RPC `public.hold_conversation_from_device(contato, conexão, dono, minutos)`
(migration `20261212100000_ia108c_posse_pelo_eco_do_aparelho.sql`, `SECURITY DEFINER`,
EXECUTE só para `service_role`) grava a posse do atendente por 30 min — mesmo prazo do
`hold_conversation` da tela, e nunca encurta uma posse já mais longa. O webhook a chama
depois de gravar a mensagem.

**Por que não pausa o robô a si mesmo.** O eco de um envio NOSSO sempre encontra a linha
`'sending'` (ou a linha já gravada com o mesmo `external_id`) e o handler retorna antes
de inserir. Só chega ao insert — e à posse — o eco de mensagem que o sistema não enviou.

**Provado por** `supabase/functions/_shared/__tests__/ia108c-posse-pelo-aparelho.test.ts`
(5 casos: posse gravada com dono e sem dono; eco nosso não grava; duplicata não grava;
falha da RPC não derruba o webhook). Regressão do webhook: 48 testes verdes
(`evolution-webhook-messages.test.ts`, `-event-coverage`, `-chatbot-l1`, `-inbound-ingest`,
`client-wallet-inbound`). `deno check` limpo; `deno lint` sem problema novo (o arquivo já
tinha 8 avisos herdados).

**Pendente.** A migration **não está aplicada** em produção — regra 8 (DDL) exige autorização
do dono. Até lá a RPC não existe e o webhook apenas registra
`[FROM_ME] posse da conversa nao registrada: 42883` (fail-open documentado no teste), sem
perder a mensagem. Falta também o ensaio real: responder pelo aparelho numa conversa sem
atendente com o fluxo `ai_l1` ligado e conferir que o bot cala por 30 min.

## Atendente que responde sem assumir (09/12/2026)

**Furo.** A posse só nascia de ação explícita (assumir, transferir, "Pausar o robô").
Atendente que respondia numa conversa sem atribuição não registrava nada, e a posse
de 30 min vencia no meio do atendimento: o `chatbot-l1` voltava a responder.

**Correção.** Migration `20261209181000_bot_pausa_quando_humano_responde.sql`: gatilho
`trg_messages_pausa_bot_humano` (AFTER INSERT em `messages`) chama
`hold_conversation(contato, 30)` — mesma função e mesma janela do "Assumir"; cada
resposta renova a janela. Erro vira WARNING e nunca barra a gravação da mensagem.

**O que distingue humano de bot.** `sender = 'agent' AND agent_id IS NOT NULL` não
basta: o bot L1 e a mensagem de ausência gravam `agent_id` = dono da conexão. O que
separa é a sessão: o atendente grava por `enqueue_outbound_message` com o JWT dele
(`auth.uid()` válido); bot, ausência, automações, follow-up e eco do celular gravam
com a service key (`auth.uid()` nulo). O gatilho só age com `auth.uid()` e com
`agent_id` igual ao perfil dele.

**Limites conhecidos.** Mensagem agendada (`dispatch_scheduled_messages`) personifica
o criador por claims e, ao disparar, também pausa o bot por 30 min. Resposta digitada
direto no celular (eco `fromMe` via webhook, service key) não registra posse.

Prova: `scripts/db-audit/bot-pausa-humano.test.sh` (Postgres 16 descartável) e guard
`scripts/ci/bot-pausa-humano.unit.mjs`. Migration **aplicada em produção** (ledger
`20261209181000`; `trg_messages_pausa_bot_humano` existe com `proacl` só `postgres` e
`service_role`).

## Produção provou o furo que sobrou (15/12/2026)

**Sintoma medido no banco de produção.** `conversation_ownership` com **0 linhas**, mesmo
com **423** mensagens de agente elegíveis gravadas depois da migration.

| Medição (produção) | Valor |
|---|---|
| `messages` total | 95.522 |
| `sender = 'agent'` | 10.435 |
| Elegíveis ao gatilho (`agent_id` + `contact_id` preenchidos) | 5.751 |
| Elegíveis gravadas após a migration | 423 |
| Dessas, com `client_message_id` (envio pelo navegador) | **0** |
| Dessas, vindas do webhook (service key) | **423** |
| `conversation_ownership` | **0** |
| Contatos sem `whatsapp_connection_id` entre as elegíveis | 0 |

**Causa raiz.** O envio do inbox não insere em `messages` pelo PostgREST: ele chama
`enqueue_outbound_message` (SECURITY DEFINER, grava `sender='agent'`, `agent_id` = perfil do
JWT), e a linha só aparece quando a Edge `message-delivery` despacha, com **service key** —
`auth.uid()` nulo, e o gatilho devolve `NEW` sem agir. Em dezembro as mensagens de agente do
navegador deixaram de existir por INSERT direto (`com_client_id` por mês: 08=0, 09=389,
10=515, 11=29, 12=**0**), então o gatilho ficou sem nenhum caminho onde houvesse identidade.

**Correção.** A posse passa a ser registrada **onde o JWT está**: `src/services/outbound-message.service.ts`
chama `hold_conversation(contato, 30)` depois do despacho bem-sucedido, em
`sendOutboundMessage` e em `sendRichOutboundMessage` (texto e mensagens estruturadas —
poll, contato, botões, lista). Mesma função e mesma janela de 30 min do "Assumir": nenhuma
regra nova no banco. Melhor esforço — erro na RPC vira `console.warn` e o envio já entregue
não falha.

### Evidência

| Verificação | Resultado |
|---|---|
| `npx vitest run src/services/__tests__/outbound-message.service.test.ts` | **23/23** (4 casos novos do IA-108c) |
| `node scripts/ci/bot-pausa-humano.unit.mjs` | **7/7** |
| `npx eslint` nos arquivos tocados | limpo |
| `npx tsc -b` | limpo |
| Gatilho em produção (função × migration, byte a byte) | idêntica |
| `conversation_ownership` antes da correção | 0 linhas (defeito provado) |

### Limites que continuam

- Envio feito por Edge/automação sem JWT não registra posse — não existe identidade humana
  nesse caminho. O eco `fromMe` do celular **deixou** de ser limite: desde 12/12 ele registra
  posse por `hold_conversation_from_device` (seção acima), consolidada nesta mesma entrega.

## Conferência de 18/12/2026 — consolidação dos três caminhos

Três PRs de agentes diferentes resolveram furos **diferentes** do mesmo item e nenhuma estava
na main: #4010 (gatilho em `messages`), #4075 (posse no envio do inbox + resgate de
#4051/#4024/#3896/#3947) e #3840 (posse pelo eco do aparelho). #4075 já continha todo o #4010,
mas nenhuma cobria o caminho do celular. Consolidadas aqui, sem descartar nenhuma:

| Caminho humano | Onde a posse nasce | Origem |
|---|---|---|
| Responde pelo app, enviando pelo inbox | `outbound-message.service.ts` chama `hold_conversation` com o JWT do atendente | #4075 |
| Responde pelo celular (eco `fromMe`) | `hold_conversation_from_device` chamada pelo webhook | #3840 |
| INSERT direto em `messages` pelo PostgREST | `trg_messages_pausa_bot_humano` (já em produção) | #4010 |

**Medição desta rodada (produção, 18/12/2026):** `conversation_ownership` = **0 linhas** e
**877** mensagens `sender = 'agent'` nos últimos 7 dias — o furo segue vivo em produção até
esta entrega subir.

<lote1> - **Estado**: PARCIAL (reverificado em 09/12/2026)
<lote1>   Furo: a posse só nasce de ação explícita (assumir, transferir, "Pausar o robô"); humano que responde sem assumir, em conversa sem `assigned_to`, não pausa o bot (`supabase/functions/_shared/evolution-webhook-messages.ts:885` só barra por `assigned_to`; `docs/audits/funcionalidades-pendentes-2026-11-28/03-ia.md:104`). Coberto pelas PRs abertas #3900 (“fix(ia): bot pausa quando atendente responde conversa sem posse”) e #3896 (mesmo fix, segunda tentativa); ambas MERGEABLE e BLOCKED por CI herdada em 13/12/2026 — não abrir outra por cima. Testes não reexecutados.
<lote1> - **Existe hoje** (evidência da auditoria): Nada
<lote1> - **Falta**: Lease de posse
