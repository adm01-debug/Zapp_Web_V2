# Mensageria externa ? contrato de integracao

**Status:** o lado de entrada esta na PR #4018 (`integration-messages`); o lado de saida esta na PR
#4022 (`webhook-dispatch` + `20261216210000_api_webhooks_saida.sql`). Nenhum dos dois esta em
producao ainda. Este documento e o contrato que os dois lados compartilham.

---

## 1. O que existe

| Direcao | Quem chama | Como | Funcao/RPC |
|---|---|---|---|
| Entrada | sistema externo -> Zapp | HTTP | `integration-messages` |
| Saida | Zapp -> sistema externo | webhook assinado | `webhook-dispatch` |

O sistema externo **nao faz polling**: assina os eventos que precisa e recebe POST quando o estado
muda. Quem precisa do conteudo da mensagem busca pelo `message_id` no Zapp.

---

## 2. Eventos

| Evento | Gatilho |
|---|---|
| `message.received` | mensagem do contato entra (`messages` INSERT com `sender = 'contact'`) |
| `message.sent` | mensagem aceita pela Evolution |
| `message.delivered` | ack de entrega |
| `message.read` | ack de leitura |
| `message.failed` | envio falhou |

Nome de evento fora dessa lista e recusado no cadastro (`webhook_subscriptions_events_check`).
Precisa de outro? Peça ao chat dono do Zapp antes de assumir nome ou campo.

---

## 3. Cadastro

```sql
-- service_role
select api_webhook_register(
  'https://sistema.exemplo.com/zapp/eventos',          -- URL: so https, sem loopback/rede privada
  array['message.delivered','message.read','message.failed'],
  'Meu Sistema'                                        -- descricao livre
);

select api_webhook_set_secret('<id retornado>', '<segredo longo e aleatorio>');
select * from api_webhook_list();
select api_webhook_remove('<id>');
```

O segredo vai para o **Vault** (`webhook_secret_<id>`), nunca para a tabela: quem le o banco nao
consegue forjar um webhook.

---

## 4. A chamada

```
POST <sua url>
Content-Type: application/json
X-Zapp-Event: message.delivered
X-Zapp-Delivery: <uuid da entrega>      <- chave de idempotencia
X-Zapp-Timestamp: <unix segundos>
X-Zapp-Signature: sha256=<hex>
```

**Assinatura:** `sha256=` + HMAC-SHA256(segredo, `` `${timestamp}.${corpo_bruto}` ``) em hex.

Rejeite se:

- o timestamp tiver mais de **5 minutos** de diferenca (anti-replay);
- o HMAC nao bater (compare em tempo constante).

```ts
const esperado = await crypto.subtle.sign(
  'HMAC',
  await crypto.subtle.importKey('raw', enc.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']),
  enc.encode(`${timestamp}.${corpoBruto}`),
);
```

**Payload:** sem texto de mensagem e sem telefone. So ids, tipo, status e direcao.

```json
{
  "event": "message.read",
  "delivery_id": "uuid",
  "occurred_at": "2026-12-16T23:15:00.000Z",
  "message": { "id": "uuid", "type": "text", "status": "read", "direction": "outbound", "connection_id": "uuid" }
}
```

---

## 5. Resposta e retry

| Sua resposta | O que o Zapp faz |
|---|---|
| 2xx | entrega confirmada |
| 408, 429, 5xx ou timeout (10s) | retry em 10s, 1m, 5m, 30m, 2h |
| outro 4xx | falha permanente, sem retry |
| 5 falhas | dead letter (`status = 'failed'`) |

Responda **2xx rapido** e processe em fila propria. Nao valide nada que dependa do Zapp dentro do
handler do webhook.

---

## 6. Operacao

- Tick de 10s no `pg_cron`; o despacho tem **lease** (`claim_token`), entao duas execucoes
  simultaneas nao entregam a mesma linha.
- `consecutive_failures` na assinatura sobe a cada falha e zera no primeiro sucesso ? use para
  alertar o dono do sistema quando a integracao morrer.
- Rollback completo no cabecalho da migration.