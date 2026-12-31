# "Pode fechar" no WhatsApp -> evento `cliente.sinalizou_fechamento`

Refeito em 15/12/2026 sobre o **kit de eventos** (`promo-tarefas` 0.19.5), depois de o
coordenador REPROVAR a versão anterior (chamada HTTP direta ao Champions com segredo
próprio, fora do registro de eventos). O desenho anterior está preservado em
`origin/copilot/feat-pode-fechar-avisa-formalizacao-261215-0035` (tag `arquivo/2026-12-15/`).

## Regra de negócio (K7 do manual, mural 14/12/2026)

Venda fechada é **sempre** por e-mail, e o e-mail de formalização sai da conta corporativa do
vendedor. **WhatsApp não formaliza.** O Zapp é apenas o canal onde o cliente responde "pode
fechar"; quem formaliza é o **Champions**, dono do pedido, do closer e do e-mail.

Por isso o robô **nunca formaliza**: o sinal do Zapp vira **tarefa para o vendedor responsável**
(carteira do Singu), e a formalização segue por e-mail. Nada de criação de pedido, envio de
e-mail ao cliente ou mudança de estágio no CRM por causa deste sinal.

## O que o Zapp faz

1. `supabase/functions/whatsapp-webhook/index.ts` — no laço de entrada de mensagem, **depois**
   de `ingest_inbound_message` gravar a mensagem com sucesso.
   Pela Evolution (o caminho de produção), quem chama é `supabase/functions/evolution-webhook/index.ts`,
   via `sinalizarPodeFechar`, também depois de a mensagem estar gravada.
2. `supabase/functions/_shared/pode-fechar.ts` (`detectarPodeFechar`) classifica o texto do
   cliente. Sem gatilho, nada acontece.
3. Havendo gatilho, `publicarSinalPodeFechar` monta e chama **`eventos_publicar`** do kit uma
   única vez. Roda fora do caminho da resposta (`EdgeRuntime.waitUntil` quando disponível).
4. O desfecho é sempre registrado em **`pode_fechar_sinais`** (`publicado` / `sem_destino` /
   `falhou`) — fail-open é **visível**, não silêncio.
5. Falha do publish **nunca** vira erro para a Meta: a mensagem já foi ingerida, e um 5xx faria
   a Meta reentregar o lote inteiro.

## Evento publicado

| Campo | Valor |
| --- | --- |
| `p_tipo` | `cliente.sinalizou_fechamento` |
| `p_versao` | `1` |
| `p_origem` | `zapp` |
| `p_chave_unica` | `sinal:{message_id}` (id interno da mensagem no Zapp — reentrega da Meta não duplica evento nem tarefa) |

`p_dados`: `gatilho`, `recebido_em`, `canal` (`whatsapp`). **Só isso.**

`p_ids`: `zapp_mensagem_id` (`messages.id`), `zapp_conversa_id` (`contacts.id` — o Zapp não tem
tabela `conversations`, a thread é o contato), `zapp_conexao_id` (`whatsapp_connections.id`).

O contrato `cliente.sinalizou_fechamento@1` tem `additionalProperties: false` e é o **recebedor**
do Champions que o aplica (`eventos-inbox` em modo `exigir`). Por isso o envelope **não leva**
texto da mensagem, telefone nem nome — só ids opacos: o texto fica na trilha
`pode_fechar_sinais`, que é `service_role` com RLS fechada. Quem publica confere o envelope
contra o contrato do kit (`validarContrato`) antes de chamar `eventos_publicar`, e um envelope
fora do contrato vira `falhou` visível em vez de erro na entrega.

O envelope entregue ao destino é o do kit: `{evento_id, tipo, versao, origem, ocorrido_em, ids,
dados}` assinado com HMAC pelo segredo do destino (`PROMO_EVENTOS_<DESTINO>`), com backoff
1/2/4/8/16/32 min e morrendo na 7ª tentativa.

### Registro do contrato (pendente no kit, não neste repo)

Registrado no kit (`promo-tarefas` 0.19.8, commit `067b234`): `contratos/registro.json` traz
**dono = Zapp_Web_V2**, destino **Promo_Champions_V2.1** e `chave_negocio = "sinal:{zapp_mensagem_id}"`;
o schema vive em `contratos/eventos/cliente.sinalizou_fechamento/v1.json` e é versionado no repo
por `contratos.gerado.ts`. Sem destino ativo, o publish grava `sem_destino` em
`evento_publicacao_falha` e aparece em `evento_fila_saude` — o fato **não se perde**.

## Detecção — regra exata

Texto normalizado (minúsculas, sem acento, pontuação separada por espaço, espaço simples).

Gatilhos, avaliados por especificidade:

| Nome | Regra |
| --- | --- |
| `ja_pode_fechar` | `\bja (pode|podemos) (fechar|emitir)\b` |
| `fecha_pedido` | `\bfecha (o|esse|este) pedido\b` |
| `pode_emitir_pedido` | `\bpode (emitir|gerar|mandar|enviar) (o )?pedido\b` |
| `pode_fechar` | `\bpode(mos)? fechar\b` |

Descartados de propósito:

- **Negação**: `nao (pode|podemos|quero|vou|da) (fechar|emitir)`, `nao (e|eh) para fechar`,
  `nao fecha`, `ainda nao`.
- **Condicional**: `\bse (for|nao for|der|nao der|sair|ficar)\b`, `\bcaso\b[^.]{0,40}\bpode(mos)? fechar\b`.
  O cliente descreve uma hipótese, não pede o fechamento.
- Mensagem sem texto (mídia), texto vazio, conversa comum.

Ordem da avaliação: **negacao -> condicional -> gatilho**. Negação vence condicional.

### Falso positivo medido em produção (15/12/2026)

Janela de 90 dias, `messages.sender = 'contact'`, `is_deleted = false`, `content not null`.

| Medida | Valor |
| --- | --- |
| Mensagens de cliente na janela | 57.365 |
| Casaram o gatilho bruto | 15 |
| Negadas | 0 |
| Líquidas | 15 |
| Falsos positivos | 1 (`Se for sem gravação pode fechar o pedido direto aqui pelo site: ...`) |
| Taxa de falso positivo | **6,7%** (1/15) |

Distribuição: `pode_fechar` 6 linhas (o restante são sobreposições do mesmo texto), demais
gatilhos 0. Todas em conversa direta; **nenhuma** em grupo. A regra `CONDICIONAIS` foi criada
para esse caso real e o reduz a zero sem perder os 14 sinais legítimos ("Podemos fechar?",
"Pode fechar ou não?", "Me confirma se podemos fechar nesse valor").

## Fail-open visível

| Situação | Onde aparece |
| --- | --- |
| Sem destino ativo para o tipo | `evento_publicacao_falha.motivo = 'sem_destino'` + `evento_fila_saude` |
| RPC recusou/estourou | `pode_fechar_sinais.status = 'falhou'` com `motivo` |
| Destino recusou após 7 tentativas | `evento_publicacao_falha` do kit |
| Publish OK | `pode_fechar_sinais.status = 'publicado'` com `evento_id` |

`pode_fechar_sinais` tem índice parcial dos pendentes e a view `pode_fechar_sinais_pendentes`;
RLS ligada, `anon`/`authenticated` revogados, acesso só por `service_role`.

## Configuração

| Variável | Onde | Para que |
| --- | --- | --- |
| `PROMO_EVENTOS_CRON_SECRET` | secret do projeto Supabase | autentica o cron que chama `eventos-despachante` |
| `PROMO_EVENTOS_<DESTINO>` | secret do projeto Supabase | segredo HMAC de cada destino (lido pelo despachante) |
| `promo_eventos_despachante_url` | Vault | URL da função `eventos-despachante` usada pelo cron |
| `promo_eventos_cron_secret` | Vault | mesmo valor de `PROMO_EVENTOS_CRON_SECRET` |

Sem destino registrado nada é entregue, mas o evento fica na outbox e a falha aparece na fila de
saúde — não existe chamada HTTP direta do Zapp para outro sistema neste fluxo.

## Verificação

```
deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read \
  --allow-net=127.0.0.1 \
  supabase/functions/_shared/__tests__/pode-fechar.test.ts \
  supabase/functions/whatsapp-webhook/index.test.ts
```

- `_shared/__tests__/pode-fechar.test.ts` — 11 casos: 6 textos reais de produção, gatilhos
  secundários, negação, condicional, vazio/mídia, normalização, envelope, `publicado`,
  `sem_destino`, recusa do banco e exceção de transporte.
- `whatsapp-webhook/index.test.ts` casos `(j)` e `(k)` — "pode fechar" publica **um** evento com
  a chave da mensagem e grava a trilha, respondendo 200; mensagem comum não publica nada.

## Limites conhecidos

- O registro do tipo no kit (`contratos/registro.json` + JSON Schema) e a criação do destino
  `tarefas-inbox` são do repo do kit, não deste.
- A criação da tarefa do vendedor (carteira do Singu) é do Champions: o Zapp entrega o evento.
- Detecção é por texto: áudio transcrito e imagem não geram sinal.