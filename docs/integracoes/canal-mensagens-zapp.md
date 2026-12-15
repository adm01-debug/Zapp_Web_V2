# Canal de mensagem do ecossistema Promo (Zapp Web)

Toda mensagem aos colaboradores da Promo Brindes sai pelo WhatsApp do Zapp Web —
no contato individual **e** no grupo de trabalho. O Bitrix24 nao e canal de
mensagem (DD-02): nao existe mais ponte de mensageria por ele.

Esta porta entrega para **pessoa cadastrada** (colaborador do espelho do DP) ou
**grupo cadastrado do seu sistema**, sem duplicar em retentativa. Numero avulso
nao entra (ver "Recusas"). O envio usa o mesmo transporte do resto do Zapp
(`evoFetch`, com o token da conexao).

## Projetos e chaves

`project` e o slug do sistema consumidor e a autoridade e o **cadastro**
`public.external_projects` (`slug`, `nome`, `ativo`), nao uma lista no codigo:
as tabelas `external_*` apontam para ele por FK e a edge le os slugs com
`ativo = true` a cada chamada.

Semente (migration `20261214140000`): `promo_gifts`, `promo_champions`,
`promo_zapp`, `promo_supply`, `departamento_pessoal`, `fator_x`, `singu`,
`lalamove`, `promo_finance`, `loggi_flow`, `brindes_sicoob`, `fast_gravacoes`,
`task_gifts`, `promo_estoki`, `promo_design`, `promo_ecossistema`.

Sistema novo entra por `INSERT` no cadastro, **sem** migration e **sem** deploy
desta edge. Desligar e `ativo = false`: a FK preserva
o historico de envio e a chave daquele sistema passa a receber 403
`projeto_desligado`. Cadastro ilegivel responde 503 (falha fechada).

Cada sistema tem a **propria chave** em `public.external_project_keys`
(`project`, `api_key_hash` sha256, `active`, `note`). A chave define quem esta
chamando; o `project` do payload so pode coincidir com ela (divergir = 403
`projeto_divergente`). No banco fica so o hash.

### Cadastrar, trocar ou desligar uma chave

Feito pelo dono do canal no SQL Editor do projeto do Zapp. A chave em claro
aparece **uma unica vez**, no resultado: copie direto para o segredo do sistema,
nunca para chat, mural, commit ou log. Rodar de novo troca a chave.

```sql
with nova as (
  select '<slug>'::text as project, encode(extensions.gen_random_bytes(32), 'hex') as chave
), gravada as (
  insert into public.external_project_keys (project, api_key_hash, note)
  select project, encode(extensions.digest(chave, 'sha256'), 'hex'), 'producao' from nova
  on conflict (project) do update
    set api_key_hash = excluded.api_key_hash, active = true, updated_at = now()
  returning project
)
select project, chave from nova join gravada using (project);
```

Desligar vale na chamada seguinte e nao apaga nada:

```sql
update public.external_project_keys set active = false, updated_at = now()
where project = '<slug>';
```

## Contrato

```
POST /functions/v1/external-send-message
x-cron-secret: <chave do seu projeto>
Content-Type: application/json
```

O header continua sendo `x-cron-secret` para nao quebrar quem ja integrou, mas o
valor agora e a **chave do seu sistema** (minimo 16 caracteres). `CRON_SECRET` e
a `service_role` sao credenciais internas do Zapp e **nao** valem como credencial
de outro sistema.

| Situacao | Resposta |
|---|---|
| sem chave, chave desconhecida ou desligada | `401` |
| chave de um sistema declarando outro `project` | `403` `projeto_divergente` |
| sistema com `ativo = false` | `403` `projeto_desligado` |
| cadastro de sistemas ou de chaves ilegivel | `503` — guarde na fila e repita |

### Transicao do segredo compartilhado

`EXTERNAL_SEND_SECRET` (segredo compartilhado antigo) ainda e aceito **so para
`send`**, com `project` declarado, e **so para sistema que ainda nao tem linha em
`external_project_keys`**. Cadastrou a chave propria, o segredo compartilhado
deixa de valer para aquele sistema, mesmo que a chave seja desligada depois.
Qualquer outra acao com ele responde `403`. Ele sai de cena quando todos os
consumidores tiverem chave.

## Enviar para colaborador

```json
{
  "action": "send",
  "project": "promo_gifts",
  "audience": "collaborator",
  "recipients": [{ "email": "fulano@example.com" }],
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
| colaborador desligado no DP | `colaborador_desligado` | nao recebe mensagem interna |
| colaborador sem numero no DP | `colaborador_sem_whatsapp` | nao ha destino |

Cada recusa entra em `external_message_log` com status `failed`, entao o
consumidor ve na resposta o que nao saiu e por que.

## Idempotencia

`external_message_log (project, request_id, recipient_ref)` e unico. A primeira
chamada reivindica a linha e envia; repetir com o mesmo `request_id`:

| Estado da linha | Resultado |
|---|---|
| `sent` | `duplicate`, `state: "sent"` — nao reenvia |
| `sending` ha menos de 10 min | `duplicate`, `state: "sending"` — outra chamada esta enviando |
| `failed`, ou `sending` ha mais de 10 min | a **mesma** linha e reaberta e o envio acontece |

`duplicate` nao entra em `failed`. Se varias retentativas chegam juntas, so uma
reabre a linha e envia; as outras recebem `duplicate`. Com `state: "sending"` o
desfecho ainda nao e conhecido: repita depois para confirmar.

Sem `request_id` a edge gera um e a retentativa duplica — mande sempre um id
estavel (id do orcamento, id do alerta, data do fechamento).

## Resposta

```json
{
  "ok": true, "request_id": "...", "project": "promo_gifts",
  "audience": "collaborator", "instance_id": "PRINCIPAL",
  "delivered": 1, "failed": 0, "duplicate": 0,
  "results": [{ "ref": "fulano@example.com", "status": "sent", "message_id": "..." }]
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
    { "dp_colaborador_id": "123", "email": "fulano@example.com",
      "full_name": "Fulano", "phone": "<DDI+DDD+numero>", "active": true }
  ]
}
```

`dp_colaborador_id` e `email` sao obrigatorios; `phone` invalido entra como
vazio. `colaborador.desligado` do DP chega como `active: false` — nada e apagado.
Ate 200 linhas por chamada.

## Administrar o endereco do canal

| Acao | Campos | Quem pode |
|---|---|---|
| `upsert_group` | `group_key`, `display_name`, `wa_jid` (`...@g.us`), `instance_id`, `active` | chave do `departamento_pessoal`, para os grupos do proprio DP |
| `list` | devolve `dp_colaborador_id` e `active` dos colaboradores e os grupos do sistema | chave do proprio sistema |
| `upsert_collaborator` | contrato antigo: responde `200` com `ignored: true` e nao grava | chave do proprio sistema |

Grupo dos demais sistemas e cadastrado por admin ou supervisor do Zapp em
`external_groups`. Nao existe DELETE: desligar e `active: false`. `list` nunca
devolve nome, e-mail, telefone nem JID.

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
