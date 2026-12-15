# Barramento de eventos (kit `promo-tarefas`)

O Zapp publica no barramento central da Promo usando o kit `promo-tarefas`
(`supabase/functions/_shared/promo-tarefas/`, copiado do repositorio
`Promo_Tarefas_Integra-o_Sistemas`) e expõe as duas edges do kit.

## O que o Zapp e DONO (publica)

| Evento | Versao | Dispara quando | Fonte |
| --- | --- | --- | --- |
| `cliente.respondeu` | 1 | mensagem de entrada (`sender = 'contact'`) e gravada com `external_id` | trigger `trg_zapp_publicar_cliente_respondeu` em `public.messages` (`20261219130000`) |
| `cliente.sinalizou_fechamento` | 1 | conversa vai para `resolved` (via RPC `set_conversation_status`) | trigger `trg_zapp_publica_sinalizou_fechamento` em `public.contacts` (`20261219150000`) |

Identificadores enviados em `ids`:

- `cliente.respondeu`: `zapp_mensagem_id` (external_id do WhatsApp),
  `zapp_conversa_id` (id do contato/conversa), `singu_contato_id`.
- `cliente.sinalizou_fechamento`: os mesmos + `zapp_conexao_id`.

Chave unica (idempotencia):

- `resposta:<external_id>` ? o reenvio do webhook da Evolution nao republica.
- `sinal:<contato>:<clock_timestamp()>` ? um sinal por encerramento. Reabrir
  (`open`) limpa `contacts.zapp_ultimo_sinal_em`, entao encerrar de novo publica
  outro evento. `resolved -> resolved` nao publica.

Conteudo de conversa **nao** vai no evento: so o fato, os ids e o carimbo de tempo.

## O que o Zapp CONSOME (destino)

`evento_destinos` tem as linhas `champions` e `gifts` com `url` nula (so
enfileiramento local ate o deploy das edges de destino). Para o Zapp assinar
qualquer outro tipo (por exemplo `tarefa.*`), basta inserir/atualizar a linha em
`evento_destinos` com `tipos = array['tarefa.atribuida', ...]` e a `url` da edge
que vai receber. O recebimento e generico: `eventos-inbox` aceita todos os tipos
do registro central, valida o schema v1 e grava em `evento_inbox`.

## Edges

| Funcao | Papel | Segredo |
| --- | --- | --- |
| `eventos-inbox` | recebe evento de outro sistema (webhook) | `PROMO_EVENTOS_INBOX_SECRET` |
| `eventos-despachante` | entrega a outbox aos destinos | `PROMO_EVENTOS_DESPACHANTE_SECRET` |

As duas tem `verify_jwt = false` em `supabase/config.toml` (o kit autentica por
segredo no cabecalho, nao por JWT do Supabase).

## Cron

`20261219180000_integ_cron_eventos_despachante.sql` agenda o despachante a cada
minuto (`cron.schedule`), com o segredo gerado em `vault.secrets`
(`eventos_despachante_cron_secret`) e a anon key de `zapp_anon_key`. Em banco sem
`pg_cron`/`pg_net` a migration apenas emite NOTICE e nao agendada nada.

## Falhas

Sem destino ativo o kit **nao** grava na outbox: registra em
`evento_publicacao_falha` com `motivo = 'sem_destino'` e emite `raise warning`.
Qualquer erro dentro do gatilho fica capturado (`when others then raise warning`)
? encerrar conversa nunca falha por causa do barramento.
`public.evento_fila_saude` mostra a coluna `sem_destino` por tipo.

## Migrations

- `20261219160000_promo_eventos_barramento.sql` ? kit (copia literal, nao editar)
- `20261219170000_integ_zapp_publica_cliente_respondeu.sql`
- `20261219180000_integ_cron_eventos_despachante.sql`
- `20261219190000_integ_zapp_publica_sinalizou_fechamento.sql`

## Verificacao

Aplicadas em PostgreSQL 17 descartavel (Docker) sobre um shim com
`auth`/`vault`/`extensions`, `contacts` e `messages` minimos, sem erro, e
exercitadas 7 casos funcionais verdes:

1. mensagem do cliente publica `cliente.respondeu`;
2. mensagem do agente nao publica;
3. reenvio do webhook com o mesmo `external_id` nao duplica;
4. encerrar publica `cliente.sinalizou_fechamento` com os ids do contrato;
5. `resolved -> resolved` nao republica;
6. reabrir + encerrar publica um segundo sinal;
7. contato sem mensagem com `external_id` nao publica.