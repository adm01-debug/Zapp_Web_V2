# Gateway de mensagens do Zapp (`integration-messages`)

Regra de negocio do dono (14/12/2026): **toda mensagem aos colaboradores da Promo Brindes sai pelo
Zapp Web V2** — contato individual e grupo de trabalho. Nenhum sistema interno fala direto com a
Evolution; todos chamam esta edge.

Contrato publicado: [`zapp-messaging-api.yaml`](./zapp-messaging-api.yaml).
Contrato executavel: `supabase/functions/integration-messages/index.test.ts` (24 testes, offline).

## O que esta entregue (v1)

| Peca | Onde | Para que serve |
| --- | --- | --- |
| Edge `integration-messages` | `supabase/functions/integration-messages/` | porta unica: `POST /messages/send-text`, `POST /messages/send-media`, `POST/GET /external-send-message`, `GET /health` |
| Fila canonica | `enqueue_integration_outbound_message` / `enqueue_integration_group_outbound_message` | a mensagem entra em `public.messages` (status `sending`) e aparece no inbox, com status e recibo |
| Worker | edge `message-delivery` (chamada in-process) | entrega pela Evolution com a identidade tecnica do cliente |
| Ledger de pedidos | `public.integration_message_requests` | idempotencia persistida (`Idempotency-Key`) e rastreio do pedido ate o status final |
| Clientes | `public.integration_clients` | credencial revogavel por sistema, canais liberados, teto por minuto, conexao/fila padrao |
| Identidade tecnica | `public.profiles.kind = 'integration'` | o autor da mensagem no inbox e um perfil proprio, fora de distribuicao/presenca/ranking |
| Status de volta | trigger `trg_integration_track_message_status` | cada mudanca de `messages.status` propaga para o pedido (`accepted` -> `sent`/`delivered`/`read`/`failed`) |

Migration: `supabase/migrations/20261216090000_integration_gateway_v1.sql`.

## Credenciais

Duas formas, ambas comparadas em tempo constante:

1. `x-zapp-key: zk_live_...` — chave por sistema. O banco guarda so o HMAC-SHA256 com
   `INTEGRATION_KEY_PEPPER`, entao vazar a tabela nao permite enviar nada.
2. `Authorization: Bearer <ZAPP_INTEGRATION_API_KEY>` — segredo unico do contrato antigo (Lalamove V2
   ja usa). Mapeia para o cliente de slug `legacy-bearer` (configuravel em `INTEGRATION_LEGACY_CLIENT_SLUG`).

Sem credencial valida a edge responde `401 unauthorized`; sem os secrets configurados ela tambem
responde 401 — nunca abre por falta de configuracao.

## Envs da edge

Lidas em `depsFromEnv` (`supabase/functions/integration-messages/index.ts`):

| Variavel | Obrigatoria | Efeito |
| --- | --- | --- |
| `INTEGRATION_KEY_PEPPER` | sim, para `zk_live_` | segredo do HMAC das chaves. Trocar invalida todas as chaves emitidas |
| `ZAPP_INTEGRATION_API_KEY` | sim, para o contrato antigo | segredo unico do Bearer |
| `INTEGRATION_LEGACY_CLIENT_SLUG` | nao | cliente do Bearer antigo (default `legacy-bearer`) |
| `INTEGRATION_SEND_ENABLED` | nao | `false` = kill switch: envio responde `503 disabled`, `/health` continua 200 |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | sim | ja existem no projeto |
| `EVOLUTION_API_URL`, `EVOLUTION_API_KEY` | sim | usados pelo worker da fila |

Registro dos secrets (o dono roda; segredo nunca entra no repositorio):

```bash
supabase secrets set \
  INTEGRATION_KEY_PEPPER="$(openssl rand -hex 32)" \
  ZAPP_INTEGRATION_API_KEY="$(openssl rand -hex 32)" \
  INTEGRATION_LEGACY_CLIENT_SLUG=legacy-bearer \
  INTEGRATION_SEND_ENABLED=true \
  --project-ref tnnnlkbymytvtqngbbqh
```

`verify_jwt = false` em `[functions.integration-messages]` (`supabase/config.toml`) e proposital: o
Bearer legado nao e JWT do Supabase. A autorizacao real e a credencial acima, sempre verificada no banco.

## Provisionar um cliente

Ate a edge `integration-admin` existir (etapa 83 de
`PLANO_GATEWAY_MENSAGENS_SMS_102_ETAPAS.md`), o provisionamento e por Auth Admin + RPC, os dois com
`service_role`. O RPC `integration_create_client` exige `auth.role() = 'service_role'`, entao **nao**
funciona pelo SQL Editor.

1. Criar o usuario tecnico do sistema (uma vez por sistema):

```bash
curl -sS -X POST "https://tnnnlkbymytvtqngbbqh.supabase.co/auth/v1/admin/users" \
  -H "apikey: $SERVICE_ROLE_KEY" -H "Authorization: Bearer $SERVICE_ROLE_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"email":"integracao+lalamove@promobrindes.com.br","email_confirm":true,"user_metadata":{"integration":true}}'
```

2. Criar o cliente e receber a chave:

```bash
# a chave em texto puro existe UMA vez; guarde no cofre do sistema chamador
KEY="zk_live_$(openssl rand -base64 32 | tr -dc 'A-Za-z0-9' | head -c 40)"
HASH=$(printf '%s' "$KEY" | openssl dgst -sha256 -hmac "$INTEGRATION_KEY_PEPPER" -hex | sed 's/^.* //')

curl -sS -X POST "https://tnnnlkbymytvtqngbbqh.supabase.co/rest/v1/rpc/integration_create_client" \
  -H "apikey: $SERVICE_ROLE_KEY" -H "Authorization: Bearer $SERVICE_ROLE_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"p_slug":"lalamove","p_name":"Lalamove V2","p_agent_user_id":"<uuid do passo 1>",
       "p_key_prefix":"'"${KEY:0:16}"'","p_key_hash":"'"$HASH"'",
       "p_allowed_channels":["whatsapp"],"p_rate_limit_per_minute":120}'
```

`p_key_prefix` precisa casar com `^zk_(live|test)_[A-Za-z0-9]{2,8}$` (8 primeiros caracteres apos o
prefixo). Para o cliente do contrato antigo, use `p_key_hash: null` com `p_key_prefix: "zk_live_legacy"`:
esse cliente so autentica pelo Bearer unico.

3. Revogar: `integration_revoke_client(p_client_id)` (marca `revoked_at` + `is_active = false`).

## Como o envio funciona

1. Credencial -> cliente (`integration_authorize_key` / `integration_client_by_slug`) e teto por minuto.
2. Destino: telefone -> `integration_find_or_create_contact` (reaproveita `contacts`, respeita
   `consent_status = 'revoked'` -> `422 recipient_suppressed`); JID `@g.us` -> `whatsapp_groups`
   (grupo precisa existir: `404 message_group_not_found`).
3. `integration_begin_request`: registra o pedido com o hash do corpo. Mesma `Idempotency-Key` + mesmo
   conteudo devolve o pedido original (`202`, `idempotent: true`) sem enfileirar de novo; conteudo
   diferente responde `409 idempotency_conflict`.
4. `enqueue_integration_*`: seleciona a conexao WhatsApp (cliente -> `connected`), cria a mensagem em
   `sending` e devolve o id.
5. `integration_finish_request` + despacho in-process do `message-delivery`. Se o despacho falhar, a
   mensagem continua na fila e o sweeper (`sweep_stuck_outbound_messages`, roda a cada 1 min e age em
   mensagens paradas ha mais de 10 min) resolve — resposta nunca vira erro por causa disso
   (`dispatched: false`).

Midia: `send-media` aceita base64 puro (com `mimetype`), data URI ou URL `https://` ja publicada. Base64
sobe para o bucket privado `whatsapp-media` em `integration/<data>/<uuid>.<ext>`; a fila guarda a URL e o
worker assina (`createSignedUrl`, 300s) antes de mandar para a Evolution. Aceita jpeg/png/webp.

## Contrato `project/audience` (`/external-send-message`)

Os sistemas do ecossistema (Supply, Singu, DP, Loggi, Brindes) ja chamam a assinatura
`{action, project, audience, text, media, recipients, group_keys, group_jids, request_id}`. Essa
assinatura e servida **nesta mesma edge**, em `/external-send-message`, para nao existir uma segunda porta
de envio com regra propria:

| Chamada | O que faz |
| --- | --- |
| `GET /` ou `GET /external-send-message` | lista os grupos que o Zapp conhece (`{groups, count}`) - o chamador precisa do nome exato |
| `POST /` ou `POST /external-send-message`, `action: "send"` | envia para `recipients[]` (audiencia `collaborator`) ou `group_keys[]`/`group_jids[]` (audiencia `group`) |
| `POST` com `action: "list"` | mesma resposta do `GET` |
| `POST` com `action: "sync_collaborators"` / `"upsert_group"` | `501 action_not_implemented`: colaborador e dado do DP e grupo e cadastro do Zapp - a porta de envio nao escreve cadastro |

O slug da function e o primeiro segmento da URL, entao quem ja aponta para uma porta de envio troca so
`ZAPP_API_URL` (a raiz da edge responde o contrato). `/external-send-message` continua aceito para quem
monta o caminho completo.

Regras que valem nesse path:

- `project` tem de ser o slug do proprio cliente da chave. Outro valor responde `403 project_not_allowed`
  (um sistema nao manda mensagem "em nome" de outro).
- `recipients[].phone` tem prioridade; `recipients[].email` e resolvido para o telefone cadastrado em
  `contacts` - **nunca** se infere numero a partir do e-mail. Sem telefone: `recipient_unresolved` (422) no
  item, sem derrubar o resto do lote.
- `group_keys` casa com `whatsapp_groups.name`; `group_jids` casa com `whatsapp_groups.group_id`. Nome ou JID
  fora do cadastro: `recipient_unresolved`.
- Lote maximo de 50 destinatarios (`400 too_many_recipients`).
- Idempotencia por `request_id` + destinatario: retry do mesmo lote devolve `status: "duplicate"` no item,
  sem reenviar. `request_id` ausente vira UUID novo a cada chamada.
- `dry_run: true` resolve e valida os destinatarios sem abrir pedido nem enfileirar (`status: "dry_run"`).
- `x-cron-secret` e aceito como a credencial unica do contrato antigo (equivale ao Bearer
  `ZAPP_INTEGRATION_API_KEY`), nunca como segredo por sistema.
- Midia nesse path e **URL `https://` ja publicada** (nao aceita base64); o tipo na fila vem do `mimetype`
  (`image`, `video`, `audio`, `document`).

Resposta: `{ok, request_id, project, audience, delivered, failed, duplicate, dry_run, results[{ref, status,
message_id, error_code}]}`. `ok: false` so significa "algum item falhou" - o HTTP continua 200 com os
demais entregues.

## Codigos de erro (estaveis)

| Codigo | HTTP | Acao do chamador |
| --- | --- | --- |
| `invalid_number` | 400 | corrigir o telefone; nao repetir igual |
| `invalid_body` | 400 | corrigir o corpo |
| `unauthorized` | 401 | conferir credencial |
| `channel_not_allowed` | 403 | pedir liberacao do canal |
| `message_group_not_found` | 404 | cadastrar o grupo no Zapp |
| `idempotency_conflict` | 409 | mesma chave com outro conteudo: gerar chave nova |
| `expired` | 410 | pedido chegou depois de `expires_at` |
| `media_invalid` | 422 | corrigir midia/mimetype |
| `recipient_suppressed` | 422 | destinatario pediu para nao receber |
| `rate_limited` | 429 | repetir depois |
| `provider_rejected` | 400 | provedor recusou: nao repetir, abrir chamado |
| `instance_unavailable` | 503 | WhatsApp desconectado: reconectar |
| `disabled` | 503 | kill switch ligado |
| `delivery_failed` | 502 | fila nao aceitou o pedido |
| `not_found` | 404 | pedido ou rota inexistente |
| `internal_error` | 500 | erro interno: repetir com a mesma `Idempotency-Key` |
| `project_not_allowed` | 403 | chave de um sistema tentando enviar por outro `project` |
| `recipient_unresolved` | 422 | destinatario sem telefone no Zapp ou grupo fora do cadastro |
| `too_many_recipients` | 400 | lote acima de 50: dividir |
| `action_not_implemented` | 501 | `sync_collaborators`/`upsert_group` nao sao da porta de envio |

## Diagnostico (somente leitura)

```sql
-- pedidos recentes e o status real da mensagem
select r.created_at, c.slug, r.status, r.error_code, m.status as message_status
from public.integration_message_requests r
join public.integration_clients c on c.id = r.client_id
left join public.messages m on m.id = r.message_id
order by r.created_at desc limit 20;

-- fila presa (o sweeper marca failed depois de 1 min)
select id, status, delivery_attempt_count, created_at
from public.messages where status = 'sending' order by created_at limit 20;
```

## O que NAO esta nesta versao

- SMS (`channel: "sms"` responde `501 channel_not_implemented`) — etapas do plano de 102 passos.
- Edge `integration-admin` (criar/rotacionar chave pela UI) e pagina de Configuracoes > Integracoes.
- Webhooks de evento por cliente (falha de entrega avisando o sistema de origem).
- Cadastro de colaborador/grupo pela porta de envio (`sync_collaborators`/`upsert_group` respondem 501 de
  proposito: colaborador e do DP, grupo e do Zapp).

Nada disso esta implementado pela metade: o caminho acima e o unico, e ele esta coberto por teste.