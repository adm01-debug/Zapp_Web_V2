# "Pode fechar" do cliente -> evento do kit de eventos

- **Estado**: PARCIAL — detecção ligada à Evolution em 31/12/2026; falta configurar a entrega ao
  Champions (endereço em `evento_destinos.url` e segredo `PROMO_EVENTOS_CHAMPIONS`), decisão do dono.
- **Prioridade**: P2
- **Origem**: TAREFA do coordenador (mural 14/12/2026, linha 110) + K7 do manual; REPROVADO do
  coordenador em 15/12/2026 sobre a primeira versão.

## Regra de negócio

Venda fechada é sempre por e-mail, da conta corporativa do vendedor. WhatsApp não formaliza.
O Zapp detecta "pode fechar" e avisa quem formaliza — **sem criar pedido, sem enviar e-mail, sem
mexer em estágio**. Contrato completo em `docs/integracoes/pode-fechar-formalizacao.md`.

## Por que foi reprovado e o que mudou

A primeira versão (`origin/copilot/feat-pode-fechar-avisa-formalizacao-261215-0035`, tag
`arquivo/2026-12-15/`) fazia `POST` direto no Champions com `x-zapp-secret` e contrato próprio
`venda.pode_fechar.v1`, fora do registro de eventos, e ficava em silêncio quando falhava.

| Ponto do REPROVADO | Como ficou |
| --- | --- |
| Chamada direta fora do kit | Evento do kit: `eventos_publicar` (outbox, assinatura HMAC, idempotência por chave de negócio, backoff, fila de saúde) |
| "Fail-open" silencioso | Trilha `pode_fechar_sinais` com `publicado`/`sem_destino`/`falhou` + `evento_publicacao_falha` + `evento_fila_saude` |
| K7: robô nunca formaliza | O evento só cria tarefa para o vendedor da carteira (Champions); formalização segue por e-mail |
| Detecção por texto sem medida | Regra exata documentada + falso positivo medido em produção: 1/15 = 6,7% |

## O que entrou

- `supabase/functions/_shared/pode-fechar.ts` — `detectarPodeFechar`, `chaveDeNegocio`,
  `montarPublicacao`, `publicarSinalPodeFechar` (nunca lança).
- `supabase/functions/whatsapp-webhook/index.ts` — hook após `ingest_inbound_message` publica o
  evento e grava a trilha, com `EdgeRuntime.waitUntil`.
- `supabase/migrations/20261219160000_promo_eventos.sql` — modelo do kit de eventos (verbatim).
- `supabase/migrations/20261219160100_promo_eventos_despachante_cron.sql` — cron 1/min do
  `eventos-despachante` com guardas de Vault.
- `supabase/migrations/20261219160200_pode_fechar_sinais.sql` — trilha, view dos pendentes, RLS,
  revoke de `anon`/`authenticated`.
- `supabase/functions/eventos-despachante/` + `_shared/promo-tarefas/` — vendorizado do kit
  **0.19.8** (`.promo-tarefas.lock`), que ja traz o contrato
  `cliente.sinalizou_fechamento@1` em `contratos.gerado.ts`.
- `supabase/config.toml` — `[functions.eventos-despachante] verify_jwt = false`.
- `docs/integracoes/pode-fechar-formalizacao.md` + `docs/DEPLOYMENT.md`.

## Evidência

- `deno test` — `_shared/__tests__/pode-fechar.test.ts` 11/11 e
  `whatsapp-webhook/index.test.ts` 13/13 (casos `(j)` e `(k)` cobrem publicar e não publicar).
- Medição em produção (90 dias, project `tnnnlkbymytvtqngbbqh`): 57.365 mensagens de cliente,
  15 casaram os gatilhos, 1 condicional — 6,7% de falso positivo, tratado pela regra
  `CONDICIONAIS`.

## Contrato do evento — fechado no kit 0.19.8

`cliente.sinalizou_fechamento@1` esta registrado no kit (`contratos/registro.json`: dono =
`Zapp_Web_V2`, destino = `Promo_Champions_V2.1`, `chave_negocio = "sinal:{zapp_mensagem_id}"`), com
schema em `contratos/eventos/cliente.sinalizou_fechamento/v1.json` (`additionalProperties: false`
nos dois objetos).

O ajuste que o outro chat do Zapp pediu no mural (15/12, 03:09) foi aplicado: o envelope saiu do
formato interno antigo (`mensagem:{wamid}` + `texto`/`telefone`/`nome` em `p_dados` +
`zapp_mensagem_external_id`/`zapp_telefone`) e passou a usar **ids internos**:

- `p_chave_unica` = `sinal:{messages.id}`;
- `p_dados` = `gatilho`, `recebido_em`, `canal` — so isso;
- `p_ids` = `zapp_mensagem_id` (`messages.id`), `zapp_conversa_id` (`contacts.id`),
  `zapp_conexao_id` (`whatsapp_connections.id`).

Os ids vem do retorno de `ingest_inbound_message` (`message_id`, `contact_id`), que antes era
descartado. Numa reentrega da Meta o RPC devolve `outcome = duplicate` sem ids: o sinal **nao** e
republicado (o evento da primeira entrega ja existe com a mesma chave) e o motivo vai para o log.

`publicarSinalPodeFechar` confere o envelope contra o contrato (`validarContrato`) **antes** de
chamar `eventos_publicar`; envelope fora do contrato vira `falhou` visivel na trilha, em vez de
erro na entrega do destino.

Sem destino ativo o publish grava `sem_destino` em `evento_publicacao_falha` e a falha aparece em
`evento_fila_saude` — o fato nao se perde.

## 31/12/2026 — por que nenhum sinal tinha saído

Conferido em produção (só leitura): `pode_fechar_sinais`, `outbox` e `evento_publicacao_falha`
vazias, enquanto 18 mensagens de clientes de novembro e dezembro traziam a expressão.

1. **Webhook errado.** A detecção estava só no `whatsapp-webhook` (Meta). Toda mensagem de produção
   entra pelo `evolution-webhook`. Corrigido: ele chama `sinalizarPodeFechar`
   (`_shared/pode-fechar.ts`) depois de gravar a mensagem, só para texto recebido em conversa
   individual e com até 3 dias. As mensagens antigas não foram reprocessadas.
2. **Entrega sem configuração.** O destino `champions` está ativo e assina o tipo, mas sem `url`, e o
   segredo `PROMO_EVENTOS_CHAMPIONS` não existe nas edges. Até configurar, o sinal fica na trilha e
   na fila, sem virar tarefa do vendedor.

O registro do contrato no kit, que este cartão dava como pendente, já estava feito (0.19.8).
