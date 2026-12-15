# `cliente.respondeu` v1 — o Zapp emitindo a resposta do cliente

- **Estado**: IMPLEMENTADO (PR aberta — contém DDL, Regra 8)
- **Tarefa de origem**: mural 2026-12-15 05:12, KIT 0.19.12 — "ZAPP emite a cada resposta de cliente
  com cadência/orçamento em aberto (Meta E Evolution)". É o item 3 do contrato de mensagem a cliente (#4081).
- **Consumidores**: Champions e Gifts. Os dois PARAM a cadência automática na hora, sem clique do vendedor.
- **Dono do dado do cliente**: Singu. O Zapp **não cria** identidade, só referencia.

## 1. O que o evento carrega (e o que nunca carrega)

```json
{
  "evento": "cliente.respondeu",
  "versao": "1",
  "chave": "resposta:6b0f5c9e-0000-4000-8000-000000000001",
  "ocorrido_em": "2026-12-19T12:00:00+00:00",
  "dados": {
    "zapp_mensagem_id": "6b0f5c9e-...-0001",
    "zapp_conversa_id": "6b0f5c9e-...-0002",
    "zapp_conexao_id": "6b0f5c9e-...-0003",
    "singu_empresa_id": "48213",
    "singu_contato_id": "991",
    "gifts_orcamento_id": null,
    "canal": "whatsapp",
    "recebido_em": "2026-12-19T12:00:00+00:00"
  }
}
```

| Campo | Obrigatório | Origem |
|---|---|---|
| `zapp_mensagem_id` | sim | `messages.id` da mensagem recebida |
| `zapp_conversa_id` | sim | `messages.contact_id` — no Zapp a conversa é por contato |
| `zapp_conexao_id` | não | `messages.whatsapp_connection_id` (ou `channel_connection_id`) |
| `singu_empresa_id` | não | `crm_contact_links.external_company_id` |
| `singu_contato_id` | não | `crm_contact_links.external_contact_id` |
| `gifts_orcamento_id` | não | sempre `null` aqui — o orçamento é do Gifts |

**Nunca sai**: texto da mensagem, telefone, nome, e-mail, mídia. O corpo é montado por `montarEvento()`,
que só copia ids e metadados — o teste `index.test.ts` (caso b) falha se aparecer `texto`, `telefone`,
`phone`, `name`, `nome` ou `content` no payload.

## 2. Chave de idempotência

`resposta:{zapp_mensagem_id}` no corpo e no header `x-zapp-evento`. Duas barreiras:

1. `cliente_respondeu_outbox` tem `unique (zapp_mensagem_id, sistema)` — a mesma resposta nunca entra duas
   vezes para o mesmo consumidor.
2. O consumidor deve deduplicar pela `chave`: o retry pode reentregar depois de uma baixa que falhou.

## 3. Por que trigger e não código na edge

As respostas de cliente entram por `messages.upsert` do `evolution-webhook`, que atende **Baileys e Cloud
API (Meta)** pelo mesmo caminho (`handleIncomingMessage`). Um trigger `AFTER INSERT` em `messages`
(`sender = 'contact'`) cobre os dois provedores e qualquer caminho futuro que grave mensagem de cliente,
sem repetir a regra em cada edge. É o mesmo desenho da `ai_usage_outbox`: fila durável em tabela, então
consumidor fora do ar não perde evento.

## 4. Como ativar um consumidor

Nenhuma URL está no código. **Ativar = uma chamada** na edge despachante (a mesma que drena,
autenticada por `x-cron-secret` — o segredo do cron está no Vault, nome
`cliente_respondeu_outbox_drain_cron_secret`):

```bash
curl -X POST "https://<projeto>.supabase.co/functions/v1/cliente-respondeu-despachar?acao=destino" \
  -H "x-cron-secret: <segredo do Vault>" -H "content-type: application/json" \
  -d '{"sistema":"champions","url":"https://<host-do-champions>/functions/v1/cliente-respondeu-receber","segredo":"<32+ caracteres>"}'
```

Resposta `{"ok":true,"sistema":"champions","url":...,"ativo":true,"segredo_atualizado":true}`.
A chamada grava o segredo no Vault (nome `<sistema>_cliente_respondeu_secret`) e faz upsert do
destino — idempotente, reativado se estava desligado, e reutilizável para trocar a URL ou girar
o segredo. O segredo **nunca** volta na resposta.

O jeito manual continua valendo (RPC `cadastrar_cliente_respondeu_destino` da migration
`20261219140000`, ou `vault.create_secret` + `insert`), mas exige as duas escritas e o nome do
segredo no Vault precisa bater.

Desativar = `update public.cliente_respondeu_endpoints set ativo = false where sistema = '...'`. A fila do sistema desativado **para** (as linhas ficam
`pendente`) e volta a drenar quando ele reativar. Consumidor novo recebe a partir da ativação — não há
backfill de histórico.

## 5. Transporte

`POST <url do endpoint>` com:

| Header | Valor |
|---|---|
| `Content-Type` | `application/json` |
| `x-zapp-evento` | `cliente.respondeu` |
| `x-zapp-versao` | `1` |
| `x-internal-secret` | segredo do Vault daquele sistema |

O corpo traz também `sistema` (champions/gifts) e `chave` (`resposta:<zapp_mensagem_id>`) — o
receptor deve **deduplicar pela chave** e responder `2xx` só depois de registrar.

Resposta `2xx` = entregue. `5xx`/rede = retry no próximo tick, até **5 tentativas**, depois `esgotado`
(consultável em `cliente_respondeu_outbox.status`).

## 6. Operação

| Onde | O quê |
|---|---|
| `cliente_respondeu_outbox` | fila: uma linha por (resposta, sistema); `status` = pendente/entregue/esgotado |
| `cliente_respondeu_endpoints` | consumidores ativos |
| cron `cliente-respondeu-despachar` | a cada 2 min (minuto `:01`), lote 200, timeout 60s |
| edge `cliente-respondeu-despachar` | drena a fila; `x-cron-secret` dedicado no Vault |

Diagnóstico rápido:

```sql
-- atraso da fila
select sistema, status, count(*) from public.cliente_respondeu_outbox group by 1,2 order by 1,2;
-- últimas falhas
select sistema, ultimo_http_status, ultimo_erro, count(*)
  from public.cliente_respondeu_outbox where status <> 'entregue' group by 1,2,3;
```

## 7. O que fica pendente (e por quê)

- **Aplicar a migration e deployar a edge**: DDL e deploy são Regra 8 — só o Joaquim libera.
- **Aceite dos consumidores**: enquanto Champions e Gifts não aceitarem no mural e não existir a linha em
  `cliente_respondeu_endpoints`, a fila nasce vazia e nada sai do Zapp.
- **Filtro de "cadência/orçamento em aberto"**: essa informação é do consumidor (Champions/Gifts), não do
  Zapp — por isso o Zapp emite **toda** resposta de cliente e o consumidor decide se aquilo para uma
  cadência dele. Emitir tudo é o único jeito de o consumidor parar "na hora" sem clique.
