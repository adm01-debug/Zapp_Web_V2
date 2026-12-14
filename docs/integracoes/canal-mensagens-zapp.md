# Canal de mensagem do ecossistema Promo (Zapp Web)

Mensagem entre sistemas da Promo sai pelo WhatsApp do Zapp. O Bitrix24 deixou de
ser transporte: a ponte de webhook esta sem endpoint ativo e nenhum evento e
entregue desde 2026-12-14.

## Contrato

```
POST https://tnnnlkbymytvtqngbbqh.supabase.co/functions/v1/external-send-message
x-cron-secret: <EXTERNAL_SEND_SECRET>        (ou Authorization: Bearer <service_role>)
Content-Type: application/json
```

`verify_jwt = false` nesta edge de proposito: quem chama e servidor, sem JWT de
usuario. A guarda interna exige segredo com pelo menos 16 caracteres e falha
fechada (503) quando ele nao existe — nunca vira relay aberto.

## Enviar para colaborador

```json
{
  "project": "promo_champions",
  "audience": "collaborator",
  "text": "Seu orcamento foi aprovado",
  "recipients": [{ "email": "comercial09@promobrindes.com.br" }],
  "request_id": "orcamento-4821-aprovado"
}
```

Colaborador sem telefone cadastrado nao entra na lista de destinos: a linha
existe, o envio pula. Telefone nunca e inferido a partir do e-mail.

## Enviar para grupo de trabalho

```json
{
  "project": "promo_champions",
  "audience": "group",
  "group_keys": ["comercial"],
  "text": "Fechamento do dia: 12 orcamentos"
}
```

## Resposta

```json
{ "ok": true, "request_id": "...", "delivered": 1, "failed": 0, "duplicate": 0,
  "results": [{ "ref": "...", "status": "sent", "message_id": "..." }] }
```

`duplicate` = mesma `request_id` + destinatario ja tentado. Retry de webhook nao
manda a mensagem duas vezes.

## Administrar o endereco do canal

| action | campos |
| --- | --- |
| `upsert_collaborator` | `project`, `email`, `phone`, `full_name`, `wa_jid`, `instance_id`, `active` |
| `upsert_group` | `project`, `group_key`, `display_name`, `wa_jid` (obrigatorio `@g.us`), `instance_id` |
| `list` | `project` |

## Tabelas

- `external_collaborators` — e-mail + telefone/JID por projeto
- `external_groups` — grupo de trabalho (`@g.us`) por projeto
- `external_channel_routing` — qual instancia Evolution atende cada projeto/audiencia
- `external_message_log` — auditoria e claim de idempotencia (nunca guarda telefone)

Sem `external_channel_routing` a edge usa `EVOLUTION_INSTANCE_NAME`; sem nenhuma
das duas falha fechada (`instance_unavailable`) em vez de mandar pelo numero
errado.
