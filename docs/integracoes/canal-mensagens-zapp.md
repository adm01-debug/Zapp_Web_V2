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
  "group_keys": ["COMPRAS - DANYELLE - 2026"],
  "text": "Fechamento do dia: 12 orcamentos"
}
```

`group_keys` aceita o **apelido** registrado em `external_groups` ou o **nome
exato** do grupo que ja existe em `whatsapp_groups` (o Zapp e o dono desse
dado, entao nao ha segundo cadastro). O grupo herda a conexao do proprio grupo:
mensagem de grupo sai pela instancia que participa dele.

Para apontar um JID direto (resultado de `whatsapp_groups.group_id`):

```json
{ "project": "promo_champions", "audience": "group",
  "group_jids": ["120363425405164363@g.us"], "text": "..." }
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

Instancia de envio, em ordem: a da linha do destinatario, a rota
`external_channel_routing`, a conexao marcada `is_default` em
`whatsapp_connections`, e por ultimo `EVOLUTION_INSTANCE_NAME`. Sem nenhuma
delas a edge falha fechada (`instance_unavailable`) em vez de mandar pelo numero
errado.
