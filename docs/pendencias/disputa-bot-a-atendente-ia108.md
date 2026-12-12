# IA-108 — Disputa bot × atendente

- **Estado**: PARCIAL (reverificado em 09/12/2026)
- **Reverificado (09/12/2026)**: lease de posse entregue e aplicado (`supabase/migrations/20261129160000_ia108_lease_de_posse_bot_atendente.sql`, `20261129161000`, `20261129162000`, `20261204150000`); `supabase/functions/chatbot-l1/index.ts:158-166` consulta `conversation_owner` (fail-closed) e `src/components/inbox/chat/ChatPanelHeader.tsx:328,338,354` expõe Assumir/Devolver/Pausar o robô. "NÃO IMPLEMENTADO" e "migrations não aplicadas" abaixo estão desatualizados.
  Furo: a posse só nasce de ação explícita (assumir, transferir, "Pausar o robô"); humano que responde sem assumir, em conversa sem `assigned_to`, não pausa o bot (`supabase/functions/_shared/evolution-webhook-messages.ts:885` só barra por `assigned_to`; `docs/audits/funcionalidades-pendentes-2026-11-28/03-ia.md:104`). Coberto por outra PR. Testes não reexecutados.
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