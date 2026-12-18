# IA-108 — Disputa bot × atendente
- **Estado**: PARCIAL (reverificado em 09/12/2026)
- **Em andamento**: PR #3840 + PR #3883 + PR #3947 (trata deste item; conferir o estado antes de refazer)
- **Reverificado (09/12/2026)**: lease de posse entregue e aplicado (`supabase/migrations/20261129160000_ia108_lease_de_posse_bot_atendente.sql`, `20261129161000`, `20261129162000`, `20261204150000`); `supabase/functions/chatbot-l1/index.ts:158-166` consulta `conversation_owner` (fail-closed) e `src/components/inbox/chat/ChatPanelHeader.tsx:328,338,354` expõe Assumir/Devolver/Pausar o robô. "NÃO IMPLEMENTADO" e "migrations não aplicadas" abaixo estão desatualizados.
  Furo: a posse só nasce de ação explícita (assumir, transferir, "Pausar o robô"); humano que responde sem assumir, em conversa sem `assigned_to`, não pausa o bot (`supabase/functions/_shared/evolution-webhook-messages.ts:885` só barra por `assigned_to`; `docs/audits/funcionalidades-pendentes-2026-11-28/03-ia.md:104`). Coberto por outra PR. Testes não reexecutados.
- **Reconciliação de 18/12/2026 (IA-108c)**: o gatilho `trg_messages_pausa_bot_humano` (AFTER INSERT em `messages`, chama `hold_conversation` quando `auth.uid()` bate com o `agent_id` da linha) e a RPC `hold_conversation_from_device` **já estavam aplicados em produção** (`tnnnlkbymytvtqngbbqh`), fora do fluxo documentado em `banco.md` — nenhuma migration correspondente existia no repositório. Reconciliado nesta PR: `supabase/migrations/20261209181000_bot_pausa_quando_humano_responde.sql` e `20261212100000_ia108c_posse_pelo_eco_do_aparelho.sql` (cópia byte a byte de `pg_get_functiondef`/`pg_get_triggerdef`, nenhuma DDL nova).
  - Verificado por simulação direta (`set_config('request.jwt.claims', ...)` + chamada da RPC): a cadeia `trigger → get_profile_id_for_user → hold_conversation` funciona corretamente e grava em `conversation_ownership` quando o `auth.uid()` do agente bate com `NEW.agent_id`.
  - **Anomalia a vigiar**: `conversation_ownership` tinha 0 linhas orgânicas apesar de 753 mensagens de agente nos últimos 7 dias (antes do teste manual que inseriu a 1ª linha). A lógica está correta; não achei a causa do zero em produção real — pode ser que a condição (`sender='agent' and agent_id is not null and contact_id is not null` + a resposta ser via app, não "Pausar o robô" manual) raramente bata, ou algo na pilha de conexão (pooling) entre o INSERT via RPC e o gatilho. Recomendo ao dono acompanhar `select count(*) from conversation_ownership` nos próximos dias.
  - **Gap real que permanece**: `hold_conversation_from_device` existe no banco mas **não tem nenhum chamador** em `supabase/functions/` nem em `src/` (grep vazio) — a detecção de eco `fromMe` no webhook (responder direto pelo WhatsApp, sem passar pelo app) nunca foi ligada. Não implementado nesta PR (exigiria lógica de correlação de eco mais cuidadosa, fora do escopo de uma reconciliação de migration); fica como item separado.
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
- **Estado**: IMPLEMENTADO (reverificado em 12/12/2026)
  prática — é o contrato original da RPC, preservado de propósito.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL (reverificado em 09/12/2026)
<!-- origem 3844 --> - **Existe hoje** (evidência da auditoria): Nada
<!-- origem 3844 --> - **Falta**: Lease de posse
<!-- origem 3970 --> - **Em andamento**: PR #3840 + PR #3883 + PR #3947 (trata deste item; conferir o estado antes de refazer)
<!-- origem 4080 -->   Furo: a posse só nasce de ação explícita (assumir, transferir, "Pausar o robô"); humano que responde sem assumir, em conversa sem `assigned_to`, não pausa o bot (`supabase/functions/_shared/evolution-webhook-messages.ts:885` só barra por `assigned_to`; `docs/audits/funcionalidades-pendentes-2026-11-28/03-ia.md:104`). Coberto pelas PRs abertas #3900 (“fix(ia): bot pausa quando atendente responde conversa sem posse”) e #3896 (mesmo fix, segunda tentativa); ambas MERGEABLE e BLOCKED por CI herdada em 13/12/2026 — não abrir outra por cima. Testes não reexecutados.
<lote1> - **Estado**: PARCIAL (reverificado em 09/12/2026)
<lote1>   Furo: a posse só nasce de ação explícita (assumir, transferir, "Pausar o robô"); humano que responde sem assumir, em conversa sem `assigned_to`, não pausa o bot (`supabase/functions/_shared/evolution-webhook-messages.ts:885` só barra por `assigned_to`; `docs/audits/funcionalidades-pendentes-2026-11-28/03-ia.md:104`). Coberto pelas PRs abertas #3900 (“fix(ia): bot pausa quando atendente responde conversa sem posse”) e #3896 (mesmo fix, segunda tentativa); ambas MERGEABLE e BLOCKED por CI herdada em 13/12/2026 — não abrir outra por cima. Testes não reexecutados.
<lote1> - **Existe hoje** (evidência da auditoria): Nada
<lote1> - **Falta**: Lease de posse
  Furo: a posse só nasce de ação explícita (assumir, transferir, "Pausar o robô"); humano que responde sem assumir, em conversa sem `assigned_to`, não pausa o bot (`supabase/functions/_shared/evolution-webhook-messages.ts:885` só barra por `assigned_to`; `docs/audits/funcionalidades-pendentes-2026-11-28/03-ia.md:104`). Coberto pelas PRs abertas #3900 (“fix(ia): bot pausa quando atendente responde conversa sem posse”) e #3896 (mesmo fix, segunda tentativa); ambas MERGEABLE e BLOCKED por CI herdada em 13/12/2026 — não abrir outra por cima. Testes não reexecutados.
<!-- origem 3963 -->   Furo: a posse só nasce de ação explícita (assumir, transferir, "Pausar o robô"); humano que responde sem assumir, em conversa sem `assigned_to`, não pausa o bot (`supabase/functions/_shared/evolution-webhook-messages.ts:885` só barra por `assigned_to`; `docs/audits/funcionalidades-pendentes-2026-11-28/03-ia.md:104`). Coberto por outra PR. Testes não reexecutados.
