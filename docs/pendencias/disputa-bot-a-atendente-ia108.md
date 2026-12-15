# IA-108 — Disputa bot × atendente

- **Estado**: PARCIAL (reverificado em 09/12/2026)
- **Reverificado (09/12/2026)**: lease de posse entregue e aplicado (`supabase/migrations/20261129160000_ia108_lease_de_posse_bot_atendente.sql`, `20261129161000`, `20261129162000`, `20261204150000`); `supabase/functions/chatbot-l1/index.ts:158-166` consulta `conversation_owner` (fail-closed) e `src/components/inbox/chat/ChatPanelHeader.tsx:328,338,354` expõe Assumir/Devolver/Pausar o robô. "NÃO IMPLEMENTADO" e "migrations não aplicadas" abaixo estão desatualizados.
  Furo: a posse só nasce de ação explícita (assumir, transferir, "Pausar o robô"); humano que responde sem assumir, em conversa sem `assigned_to`, não pausa o bot (`supabase/functions/_shared/evolution-webhook-messages.ts:885` só barra por `assigned_to`; `docs/audits/funcionalidades-pendentes-2026-11-28/03-ia.md:104`). Coberto pela migration `20261209181000_bot_pausa_quando_humano_responde.sql` (resgate em PR própria da rodada de 15/12, origem #3896/#3900); guard `scripts/ci/bot-pausa-humano.unit.mjs` roda verde (7/7).
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Disputa bot × atendente.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Pausa do bot após intervenção humana
- **Existe hoje** (evidência da auditoria): Nada
- **Falta**: Lease de posse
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
`scripts/ci/bot-pausa-humano.unit.mjs`. Migration ainda não aplicada em produção.
