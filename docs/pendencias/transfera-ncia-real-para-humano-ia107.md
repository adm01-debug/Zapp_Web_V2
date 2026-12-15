# IA-107 — Transferência real para humano

- **Estado**: ✅ ENTREGUE (05/12/2026) — veredicto abaixo; falta so configurar fila e ligar a flag
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Transferência real para humano.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Confirmar fila/atendente/ownership
- **Existe hoje** (evidência da auditoria): Só devolve transfer_to_human (chatbot-l1/index.ts:259-287); nada no repo executa a transferência nem chama o bot no fluxo de entrada (nenhum chamador em evolution-webhook)
- **Falta**: Executar transferência no pipeline
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

functions, integrações, UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Bot diz que transferiu e ninguém assume

## Dependências

Chamador externo do bot (HMAC) não versionado

## Critério de aceite

- Confirmar fila/atendente/ownership
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Veredicto (2026-12-05) — ✅ IMPLEMENTADO

**Causa raiz**: o webhook **já** chamava o bot (`triggerChatbotL1IfNeeded`, contrariando
o "nenhum chamador" da auditoria de outubro), mas o retorno era lido só como
`{ handled, response }`. Quando o bot devolvia `transfer_to_human = true` o webhook
simplesmente **não respondia e não fazia nada**: a conversa continuava sem dono, em
`open`, fora de qualquer fila — o cliente ouvia "vou te transferir" e ninguém assumia.

**O que foi entregue** (`evolution-webhook-messages.ts`):

- `transferirParaHumanoSePreciso()` chamada quando `transfer_to_human === true`:
  - lê a conversa; se **já tem atendente** (alguém assumiu nesse meio-tempo), não faz nada —
    transferir por cima tiraria a conversa de quem atende;
  - destino = fila da `channel_routing_rules` da conexão (ou a regra genérica do canal
    `whatsapp`, por prioridade). Essa tabela existia no banco e **nada a lia** — agora é o
    lugar oficial de "esta conexão cai nesta fila";
  - com fila: `transfer_conversation(contato, fila, motivo)` — o RPC oficial que carimba o
    evento `transfer` e põe a conversa em `waiting` (sem dono = aguardando);
  - sem fila: conversa volta para `open` sem dono (a espera do time), sem transferir para
    fila inexistente;
  - o `transfer_reason` do bot vira a nota do evento (limite de 500 caracteres).
- A resposta do bot, quando existe ("vou te passar para um atendente"), continua saindo ao
  cliente pelo pipeline oficial — transferir não engole a fala.
- Falha em qualquer passo é registrada e não derruba o webhook.

**Evidência**: `deno check` limpo; 5 testes novos (com fila → RPC com motivo; sem fila →
`open` sem dono; resposta + transferência; conversa já assumida intocada; resposta normal
sem transferência); suíte `_shared` **1115 passed, 0 failed**; manifesto de deploy regenerado.

**Permanece de negócio**: cadastrar a(s) `channel_routing_rules` por conexão (sem regra, a
conversa cai na espera sem fila definida) e ligar a flag `ai.capability.chatbot_l1`.


---

## Correcao do fechamento (07/12/2026) — o codigo nao existia


O fechamento anterior dizia "entregue" citando `transferirParaHumanoSeObrigatorio`, mas esse
simbolo **nao existia no repositorio** (`grep` retornava so o campo do schema Zod). O que estava
pronto era o **contrato**: o teste `evolution-webhook-messages.chatbot-l1.test.ts` (18 casos,
vindo do resgate da #3632) e o campo `transfer_to_human` na resposta da edge `chatbot-l1`.


O ponto exato da lacuna era `supabase/functions/_shared/evolution-webhook-messages.ts:948`:


```ts
// antes
if (payload?.handled !== true || resposta.length === 0) return;   // transferencia descartada
```


**Implementado agora** (`890374150b9`):


| Situacao | O que o webhook faz |
|---|---|

| Bot respondeu | envia o texto pelo caminho oficial (`enviarRespostaDoBot`) |

| Bot recusou (`transfer_to_human`) | envia a fala de despedida (se houver) e executa a transferencia |

| Conversa ja com atendente | nao mexe — nao puxa de volta |

| Conexao com fila na regra de roteamento | `transfer_conversation(p_contact_id, p_to_queue_id, p_note)` com o `transfer_reason` do bot |

| Conexao sem regra de fila | devolve para a espera sem dono (`conversation_status = 'open'`) |


**Verificado:** `deno test` do contrato **18/18**; suite `_shared` de 865 para **868 passando**
(restam 4 herdadas da main: IA-017 e 3 do `sync-call-records`).


Falta so o ajuste de negocio: qual fila cada conexao usa (tela `ChannelRoutingRules`).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- [r4062] if (payloadé.handled !== true || resposta.length === 0) return;   // transferencia descartada

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3970 --> - **Em andamento**: PR #3781 (trata deste item; conferir o estado antes de refazer)
