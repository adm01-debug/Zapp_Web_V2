# Canal de mensagem do ecossistema Promo (Zapp Web)

Toda mensagem aos colaboradores da Promo Brindes sai pelo WhatsApp do Zapp Web —
no contato individual **e** no grupo de trabalho. O Bitrix24 nao e canal de
mensagem (DD-02): nao existe mais ponte de mensageria por ele.

## Duas camadas, uma porta cada

| Camada                              | Edge                           | Para quem                                                                                 |
| ----------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------------- |
| Transporte                          | `integration-messages` (#4018) | numero cru: `POST /messages/send-text`, `/messages/send-media`, `GET /health`             |
| Endereco + idempotencia + auditoria | `external-send-message` (esta) | colaborador por e-mail, grupo de trabalho por chave/nome/JID, sem duplicar em retentativa |

As duas usam o **mesmo transporte**: `evoFetch` de `_shared/evolution-send.ts`,
com o token da conexao (`resolveInstanceToken`). Nao existe segunda chamada a
Evolution em nenhuma delas — mudar transporte e uma mudanca nos dois de uma vez.

Projetos atendidos: `promo_gifts`, `promo_champions`, `promo_zapp` e
`promo_supply`.

Depois de entregue, a mensagem e espelhada na conversa (`messages`), para o
atendente do Zapp ver o que a empresa ja mandou antes de responder. Destinatario
fora do catalogo do Zapp nao tem conversa e nao e espelhado.

Se voce so tem o numero do WhatsApp, use a camada de transporte. Se voce tem o
e-mail do colaborador ou o nome do grupo, use esta: ela resolve o endereco,
garante idempotencia e deixa o registro de envio.

## Contrato

```
POST /functions/v1/external-send-message
x-cron-secret: <EXTERNAL_SEND_SECRET>
Content-Type: application/json
```

`EXTERNAL_SEND_SECRET` e o unico segredo aceito de fora (minimo 16 caracteres).
`CRON_SECRET` e a `service_role` sao credenciais internas do Zapp e **nao**
valem como credencial de outro sistema. Sem `EXTERNAL_SEND_SECRET` configurado a
edge responde `503` (falha fechada) e nada e enviado.

## Enviar para colaborador

```json
{
  "action": "send",
  "project": "promo_gifts",
  "audience": "collaborator",
  "recipients": [{ "email": "fulano@promobrindes.com.br" }],
  "text": "Ola! ...",
  "request_id": "gifts-orcamento-1234"
}
```

`recipients[].phone` com numero E.164 ainda funciona, mas o caminho normal e o
e-mail: o colaborador e **espelho do Departamento Pessoal**. Quem nao tem
telefone no DP nao recebe — a linha existe, o envio pula esse destinatario.
Telefone nunca e inferido a partir do e-mail.

## Enviar para grupo de trabalho

```json
{
  "action": "send",
  "project": "promo_champions",
  "audience": "group",
  "group_keys": ["Comercial Promo"],
  "text": "Fechamento do dia",
  "request_id": "champions-fechamento-2026-12-15"
}
```

`group_keys` aceita tres formas, nesta ordem:

1. apelido registrado em `external_groups` (`group_key`);
2. **nome exato do grupo** ja existente no Zapp (`whatsapp_groups.name`) — o
   grupo de trabalho nao precisa de cadastro novo: a edge herda a conexao do
   proprio grupo;
3. `group_jids: ["1203630...@g.us"]` com o JID cru, quando quem chama ja o tem.

Resposta e log usam `ref` = e-mail (colaborador) ou `group_key`/JID (grupo).
Telefone nunca entra no log.

## Idempotencia

`external_message_log (request_id, recipient_ref)` e unico: repetir a chamada
com o mesmo `request_id` devolve `duplicate` para o destinatario e **nao**
reenvia. Sem `request_id` a edge gera um e a retentativa duplica — mande sempre
um id estavel (id do orcamento, id do alerta, data do fechamento).

## Resposta

```json
{
  "ok": true,
  "request_id": "...",
  "project": "promo_gifts",
  "audience": "collaborator",
  "instance_id": "PRINCIPAL",
  "delivered": 1,
  "failed": 0,
  "duplicate": 0,
  "results": [
    {
      "ref": "fulano@promobrindes.com.br",
      "status": "sent",
      "message_id": "..."
    }
  ]
}
```

Limite de 50 destinatarios por chamada (acima disso, pagine).

## Espelho do colaborador (dono do dado: Departamento Pessoal)

O colaborador e dado do DP (DD-03). Esta edge **espelha**, nao cadastra:

```json
{
  "action": "sync_collaborators",
  "collaborators": [
    {
      "dp_colaborador_id": "123",
      "email": "fulano@promobrindes.com.br",
      "full_name": "Fulano",
      "phone": "5511999999999",
      "active": true
    }
  ]
}
```

`dp_colaborador_id` e `email` sao obrigatorios; `phone` invalido entra como
vazio. `colaborador.desligado` do DP chega como `active: false` — nada e
apagado. Ate 200 linhas por chamada.

## Administrar o endereco do canal

| Acao           | Campos                                                                                 |
| -------------- | -------------------------------------------------------------------------------------- |
| `upsert_group` | `project`, `group_key`, `display_name`, `wa_jid` (`...@g.us`), `instance_id`, `active` |
| `list`         | `project` — devolve colaboradores (espelho) e grupos do projeto                        |

Só admin/supervisor le e edita. Nao existe DELETE: desligar e `active: false`.

## Tabelas

- `external_collaborators` — espelho do DP (`dp_colaborador_id` unico, e-mail,
  telefone/JID)
- `external_groups` — apelido de grupo de trabalho por projeto (JID `@g.us`)
- `external_channel_routing` — qual instancia atende cada projeto/audiencia
- `external_message_log` — auditoria + claim de idempotencia (escrita pela edge)

## Ordem de escolha da instancia

instancia da linha (colaborador/grupo) → `external_channel_routing` do
projeto/audiencia → conexao `is_default` do Zapp → `EVOLUTION_INSTANCE_NAME`
(reserva). Sem nenhuma delas a edge falha fechada: mandar pela conexao errada
entregaria mensagem da empresa por um numero que o colaborador nao reconhece.
