# X069 — Escala, realtime, eco no Chat, auditoria

- **Estado**: PARCIAL (parte 1 entregue em 06/12/2026)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)

## Descrição e origem

Escala, realtime, eco no Chat, auditoria.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Mensagem da campanha aparece no Chat; 50k/300 ms
- **Existe hoje** (evidência da auditoria): Suites RLS/leases
- **Falta**: Inserção em messages e medição (reverificado 10/12/2026 — parte (A) "mensagem da campanha aparece no Chat" e dedupe do eco já em produção (migration 20261207120000, PR #3713). Resta só (B): medir 50k/300ms do Realtime — exige carga sintética de 50k linhas contra o Realtime real do Supabase (sandbox sem CLI local) ou inserir 50k linhas sintéticas em produção (dado em massa, não reversível trivialmente). Decisão do dono: ambiente/método do benchmark.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, RLS/permissões, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Atendente não vê no chat o que a campanha enviou

## Dependências

X033

## Critério de aceite

- Mensagem da campanha aparece no Chat; 50k/300 ms
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Implementação — 06/12/2026 (parte 1: mensagem da campanha aparece no Chat)

**Causa do buraco no histórico:** `record_talkx_recipient_sent`
(`supabase/migrations/20260912110000_harden_talkx_delivery_receipts.sql:52-111`)
contabilizava a entrega em `talkx_recipients`/`talkx_campaigns` e **não gravava nada em
`messages`**. O cliente recebia o disparo no WhatsApp; o agente abria a conversa e não
via o que a campanha mandou — daí a resposta do cliente aparecer "do nada".

**Entrega:** `supabase/migrations/20261207120000_x069_campanha_aparece_no_chat.sql`
recria a RPC e espelha a mensagem em `messages` na **mesma transação** da confirmação,
com:

- `contact_id` do destinatário, `whatsapp_connection_id` da campanha, `sender = 'agent'`,
  `status = 'sent'`, `channel_type = 'whatsapp'`;
- texto congelado: `personalized_message` → `message_template` → constante (nunca vazio);
- mídia: `media_url_snapshot` e `message_type` = `media_type_snapshot` (fallback `image`);
- `external_id` do provedor, para o eco/recebimento casarem depois.

**Idempotência de graça:** a UPDATE da claim só vence com `status = 'sending'` e o token
da vez, então a mensagem entra uma única vez por entrega confirmada; reenvio manual abre
nova claim e novo `external_id` — logo, nova mensagem. Ainda há um `NOT EXISTS` por
`external_id` como segunda barreira.

**Resiliência:** o INSERT fica num sub-bloco com `EXCEPTION WHEN OTHERS`. Se `messages`
recusar a linha (CHECK novo, coluna renomeada), a entrega já confirmada pelo provedor
**não** vira falha contábil nem manda o destinatário para quarentena.

**Verificado de verdade** — `node --test scripts/db-audit/talkx-campanha-no-chat.test.mjs`
(Postgres 17 descartável em container):

- **A1 (vermelho)** com a versão anterior: entrega contabilizada (`status = sent`,
  `sent_count = 1`) e `messages` com **0** linhas — prova o defeito.
- **B2**: mensagem com contato, conexão, texto, `message_type = document`, mídia,
  `external_id`, `status = sent`, `channel_type = whatsapp`.
- **B3**: sem mídia → `message_type = text` e o texto congelado do destinatário.
- **B4**: claim reusada é recusada e não duplica a mensagem.
- **C1**: com `CHECK` proibindo o conteúdo, a RPC conclui (entrega `sent`) e a trilha do
  Chat simplesmente não é gravada.

Também verde: `scripts/ci/docs-estado-registry-convention.unit.mjs` (9),
`replay-migrations-guard.unit.mjs` (8), `migration-drift-stdout.unit.mjs` (2).

**Pendência de produção:** a migration está na PR #3713 e só vai ao banco na promoção
das migrations (regra 8 — exige autorização do dono).

**Continua aberto neste item:** a medição de escala (50k / 300 ms) do realtime e o eco
no Chat — é benchmark de carga, não código de produto.
