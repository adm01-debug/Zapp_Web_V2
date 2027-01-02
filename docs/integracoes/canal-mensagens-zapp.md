# Canal de mensagem do ecossistema Promo (Zapp Web)

Toda mensagem aos colaboradores da Promo Brindes sai pelo WhatsApp do Zapp Web —
no contato individual **e** no grupo de trabalho. O Bitrix24 nao e canal de
mensagem (DD-02): nao existe mais ponte de mensageria por ele.

## Duas camadas, uma porta cada

| Camada | Edge | Para quem |
|---|---|---|
| Transporte | `integration-messages` (#4018) | numero cru: `POST /messages/send-text`, `/messages/send-media`, `GET /health` |
| Endereco + idempotencia + auditoria | `external-send-message` (esta) | colaborador do espelho do DP, grupo de trabalho cadastrado do projeto, sem duplicar em retentativa |

As duas usam o **mesmo transporte**: `evoFetch` de `_shared/evolution-send.ts`,
com o token da conexao (`resolveInstanceToken`). Nao existe segunda chamada a
Evolution em nenhuma delas — mudar transporte e uma mudanca nos dois de uma vez.

Se voce so tem o numero do WhatsApp, use a camada de transporte. Nesta camada o
destinatario e sempre uma **pessoa cadastrada** (colaborador) ou um **grupo
cadastrado do seu projeto**: numero avulso nao entra (ver "Recusas").

## Projetos e chaves

`project` e o slug do sistema consumidor e a autoridade e o **cadastro**
`public.external_projects` (`slug`, `nome`, `ativo`), nao uma lista no codigo:
as tabelas `external_*` apontam para ele por FK e a edge le os slugs com
`ativo = true` (cache de 60 s).

Semente (migration `20261218120000`): `promo_gifts`, `promo_champions`,
`promo_zapp`, `promo_supply`, `departamento_pessoal`, `fator_x`, `singu`,
`lalamove`, `promo_finance`, `loggi_flow`, `brindes_sicoob`, `fast_gravacoes`,
`task_gifts`, `promo_estoki`, `promo_design`, `promo_ecossistema`.

Sistema novo entra por `INSERT` no cadastro (ou pela tela, admin), **sem**
migration e **sem** deploy desta edge. Desligar e `ativo = false`: a FK preserva
o historico de envio e a edge passa a recusar o slug. `project` fora do cadastro
responde 400 `projeto_invalido`; cadastro ilegivel responde 503 (fail closed).

Cada sistema tem a **propria chave** em `public.external_project_keys`
(`project`, `api_key_hash` sha256, `active`, `note`). A chave define quem esta
chamando; o `project` do payload so pode coincidir com ela (divergir = 403
`projeto_divergente`). Provisionar/rotacionar e a acao `upsert_project_key`
(abaixo) — a chave em claro aparece **uma unica vez**, na resposta; no banco fica
so o hash.

## Contrato

```
POST /functions/v1/external-send-message
x-cron-secret: <chave do seu projeto>
Content-Type: application/json
```

O header continua sendo `x-cron-secret` para nao quebrar quem ja integrou, mas o
valor agora e a **chave do seu sistema** (minimo 16 caracteres). `CRON_SECRET` e
a `service_role` sao credenciais internas do Zapp e **nao** valem como credencial
de outro sistema. Sem nenhuma chave cadastrada a edge responde `503` (falha
fechada); chave desconhecida responde `401`.

`EXTERNAL_SEND_SECRET` (segredo compartilhado antigo) ainda e aceito **so na
transicao**: identifica a chamada sem projeto, escreve no log um aviso e nao
libera acao administrativa. Ele sai de cena quando todos os consumidores tiverem
chave propria.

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

`recipients[]` aceita `collaborator_id` (ou `dp_colaborador_id`) **ou** `email`
corporativo, ambos resolvidos no espelho do Departamento Pessoal. Quem nao tem
telefone no DP nao recebe: o destinatario volta como `failed`
`colaborador_sem_whatsapp`. Telefone nunca e inferido a partir do e-mail.

## Enviar para grupo de trabalho

```json
{
  "action": "send",
  "project": "promo_champions",
  "audience": "group",
  "group_keys": ["comercial-promo"],
  "text": "Fechamento do dia",
  "request_id": "champions-fechamento-2026-12-15"
}
```

`group_keys` so aceita `group_key` **cadastrado em `external_groups` do proprio
projeto** (`active = true`, JID `@g.us`). Grupo de cliente (`whatsapp_groups`) e
grupo de outro projeto ficam fora: quem entrega mensagem da empresa em grupo
errado nao tem como desfazer. Chave nao cadastrada volta como `failed`
`grupo_nao_cadastrado`.

Resposta e log usam `ref` = e-mail/id do colaborador ou `group_key`. Telefone e
JID nunca entram no log.

## Recusas (o canal nao e relay)

| Payload | Codigo | Por que |
|---|---|---|
| `recipients[].phone` / `wa_jid` / `group_jid` | `telefone_nao_aceito` | numero avulso burlaria o cadastro do DP e o log de quem recebeu |
| `group_jids` cru | `group_jid_nao_aceito` | grupo so por chave cadastrada do projeto |
| destinatario sem `collaborator_id`/`email` | `destinatario_invalido` | nao ha o que resolver |
| e-mail/ID fora do espelho | `colaborador_desconhecido` | colaborador nao cadastrado no DP |

Cada recusa entra em `external_message_log` com status `failed`, entao o
consumidor ve na resposta o que nao saiu e por que.

## Idempotencia

`external_message_log (request_id, recipient_ref)` e unico. A primeira chamada
reivindica a linha (lease de 5 min) e envia; repetir com o mesmo `request_id`:

| Estado da linha | Resultado no destinatario |
|---|---|
| `sent` | `failed`, `error_code: "duplicate"`, `duplicate_state: "sent"` — ja enviada, nao reenvia |
| `sending` recente | `failed`, `error_code: "duplicate"`, `duplicate_state: "sending"` — outra chamada esta enviando |
| `failed` ou lease vencido | a **mesma** linha e reaberta e o envio acontece |

So de como entregue o `duplicate_state: "sent"`; com `"sending"`, pergunte de
novo depois. O contador `duplicate` do topo da resposta fica em 0: as repeticoes
contam em `failed`.

Sem `request_id` a edge gera um e a retentativa duplica — mande sempre um id
estavel (id do orcamento, id do alerta, data do fechamento).

## Resposta

```json
{
  "ok": true, "request_id": "...", "project": "promo_gifts",
  "audience": "collaborator", "instance_id": "PRINCIPAL",
  "delivered": 1, "failed": 0, "duplicate": 0,
  "results": [{ "ref": "fulano@promobrindes.com.br", "status": "sent", "message_id": "..." }]
}
```

Limite de 50 destinatarios por chamada (acima disso, pagine) e de **600 envios
por minuto por projeto**; acima disso a resposta e `429` com a mensagem
`limite de taxa do canal excedido` — nao insista em loop, espere e reagrupe.

## Espelho do colaborador (dono do dado: Departamento Pessoal)

O colaborador e dado do DP (DD-03). Esta edge **espelha**, nao cadastra, e a
escrita exige a **chave do `departamento_pessoal`** (chave de outro sistema
responde `403`):

```json
{
  "action": "sync_collaborators",
  "collaborators": [
    { "dp_colaborador_id": "123", "email": "fulano@promobrindes.com.br",
      "full_name": "Fulano", "phone": "5511999999999", "active": true }
  ]
}
```

`dp_colaborador_id` e `email` sao obrigatorios; `phone` invalido entra como
vazio. `colaborador.desligado` do DP chega como `active: false` — nada e apagado.
Ate 200 linhas por chamada.

## Administrar o endereco do canal

| Acao | Campos | Quem pode |
|---|---|---|
| `upsert_group` | `project`, `group_key`, `display_name`, `wa_jid` (`...@g.us`), `instance_id`, `active` | chave do `departamento_pessoal` (dono do endereco) |
| `list` | `project` — devolve colaboradores (id, e-mail, nome, `active`) e grupos do projeto | chave do proprio projeto |
| `upsert_project_key` | `project`, `note` — devolve `key` em claro uma vez | **so** o `EXTERNAL_SEND_SECRET` do canal (chave de sistema responde 403) |

`upsert_project_key` e o unico caminho que fala com `EXTERNAL_SEND_SECRET` depois
do bootstrap: um sistema nao pode cunhar chave para outro, e o DP nao pode cunhar
chave nenhuma — quem provisiona e o dono do canal e a chave aparece uma vez.

Nao existe DELETE: desligar e `active: false`. `list` nunca devolve telefone,
JID de colaborador nem a chave — so o endereco logico.

## Tabelas

- `external_projects` — cadastro dos sistemas consumidores (`slug` unico)
- `external_project_keys` — chave por sistema (so o hash sha256)
- `external_collaborators` — espelho do DP (`dp_colaborador_id` unico, e-mail, telefone/JID)
- `external_groups` — grupo de trabalho cadastrado por projeto (JID `@g.us`)
- `external_channel_routing` — qual instancia atende cada projeto/audiencia
- `external_message_log` — auditoria + claim de idempotencia (escrita pela edge)

## Ordem de escolha da instancia

instancia da linha (colaborador/grupo) -> `external_channel_routing` do
projeto/audiencia -> conexao `is_default` do Zapp -> `EVOLUTION_INSTANCE_NAME`
(reserva). Sem nenhuma delas a edge falha fechada: mandar pela conexao errada
entregaria mensagem da empresa por um numero que o colaborador nao reconhece.

## Retorno de entrega, leitura e falha (E332)

O envio externo nao morre no aceite: cada envio de `external_message_log`
guarda o estado observado (`delivery_status`) e o consumidor pode perguntar ou
ser avisado. A fonte e uma so — a linha do proprio envio.

### Consultar o estado

```json
{ "action": "status", "request_id": "ped-1", "ref": "5511999999999" }
```

- `request_id` e obrigatorio; `ref` (destinatario) e opcional.
- Respondde com `status` (resposta do provedor no envio: `sent`/`failed`),
  `delivery_status` (`pending|sent|delivered|read|failed`), `delivered_at`,
  `read_at`, `failed_at`, `error_code`.
- `project` e o da chave que chamou; mensagem de outro projeto responde 404
  `mensagem_nao_encontrada` (nao revela existencia).
- So a chave do sistema consulta. O segredo de cron do canal nao serve.

### Estados

| `delivery_status` | Quando |
|---|---|
| `pending` | aceito, sem resposta do provedor |
| `sent` | provedor confirmou o envio |
| `delivered` | recibo de entrega do WhatsApp |
| `read` | recibo de leitura |
| `failed` | erro no envio, erro do provedor ou envio preso sem confirmacao |

Entrega e leitura so avancam (`delivered` -> `read`). **Falha e fato proprio**:
um `ERROR` do provedor depois de `delivered` registra `failed` e avisa, porque
o destinatario pode nao ter recebido; depois de `read` a falha nao sobrescreve.
Recibo repetido nao gera segundo aviso.

### Aviso (outbox do kit de eventos)

- Tipo `mensagem.externa.delivered`, `mensagem.externa.read`,
  `mensagem.externa.failed`.
- Chave de negocio `envio:<id>:<estado>` (idempotente: o mesmo fato e um evento so).
- So sai se o sistema estiver em `external_message_consumidores` apontando para
  um destino ativo do kit (`evento_destinos.nome`). Sem cadastro, o consumidor
  so consulta. O segredo fica no destino do kit, nunca no banco.

### Enviar de volta e varredura

- `action: "marcar_falhas_pendentes"` (so com `PROMO_EVENTOS_CRON_SECRET`):
  o que ficou em `sending` sem confirmacao por `minutos` (padrao 15) vira
  `failed` e avisa.
- O webhook da Evolution (`messages.update`) alimenta o estado pelo recibo do
  provedor; `messages`/`talkx_*`/`multiplix_*` nao mudam.

### Tabelas

- `external_message_events` — trilha das transicoes aceitas (idempotencia do aviso)
- `external_message_consumidores` — sistema -> destino do kit que recebe o aviso
