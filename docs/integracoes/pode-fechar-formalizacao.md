# "Pode fechar" no WhatsApp -> formalizacao da venda

Implementado em 15/12/2026 (TAREFA do coordenador de 14/12/2026, mural linha 110).
Reescrito em 15/12/2026 para atender ao `CORRIGIR` do coordenador (mural linha 353).

Regra de negocio do contrato "ORCAMENTO E VENDA FECHADA" (mural, 14/12/2026):
venda fechada e **sempre** por e-mail, e o e-mail de formalizacao sai da conta
corporativa do vendedor. **WhatsApp nao formaliza.** O Zapp e apenas o canal onde
o cliente responde "pode fechar"; quem formaliza o pedido e o Champions, dono do
pedido, do closer e do e-mail.

Este documento cobre **so** a parte do Zapp: detectar o sinal e publicar o FATO
(`cliente.sinalizou_fechamento`) na fila de eventos do ecossistema. Nao existe
criacao de pedido, nem envio de e-mail ao cliente, nem mudanca de estagio no CRM
por causa deste evento. A TAREFA do vendedor e o e-mail de formalizacao sao do
Champions (regra K7).

## Por que evento na fila, e nao POST direto

A primeira versao fazia `POST` direto no Champions com `x-zapp-secret` e um
contrato proprio (`venda.pode_fechar.v1`). Isso foi reprovado pelo coordenador:
aviso entre sistemas tem de ser **evento do kit** (RB-004) — envelope unico,
assinatura, idempotencia por `evento_id` e registro no catalogo de eventos ?,
nao uma chamada com segredo e contrato particulares.

O Zapp ainda nao tem o kit (`_shared/promo-tarefas/eventos.ts`, do Loggi), mas ja
tem a **outbox de eventos** do contrato 090 (`public.outbox_events`,
`supabase/migrations/20261009012702_ia_outbox_stats_hmac.sql`), que e a mesma
mecanica: linha assinada, `UNIQUE (origem, event_id)` para idempotencia, leitura
apenas das pendentes (`processed_at is null`) e entrega com retentativa pelo
despachante. Usar a outbox agora entrega o mesmo resultado do kit sem inventar
uma segunda infraestrutura; quando o kit entrar no Zapp, o despachante le esta
mesma fila.

## O que o Zapp faz

1. `supabase/functions/whatsapp-webhook/index.ts`, no laco de entrada de mensagem,
   depois de `ingest_inbound_message` ter gravado a mensagem com sucesso.
2. `supabase/functions/_shared/pode-fechar.ts` (`detectarPodeFechar`) classifica o
   texto do cliente. Sem gatilho, nada acontece.
3. Havendo gatilho, `avisarFormalizacao` monta o envelope, assina o corpo
   canonico (HMAC-SHA256) e grava **uma** linha em `public.outbox_events`.
   Roda fora do caminho da resposta: `EdgeRuntime.waitUntil` quando disponivel,
   aguardado no teste local para poder ser observado.
4. Falha nunca vira erro para a Meta: a mensagem ja foi ingerida e um 5xx faria a
   Meta reentregar o lote inteiro. A resposta a Meta e sempre 200.

## Contrato do evento

Tipo proposto ao coordenador para registro no kit: **`cliente.sinalizou_fechamento`**,
versao `1`, origem `whatsapp-webhook`. Enquanto o tipo nao estiver registrado no
catalogo do kit, ele existe aqui e na outbox — o registro no kit e do coordenador.

Envelope (mesmo formato do kit: `evento_id`, `tipo`, `versao`, `origem`,
`ocorrido_em`, `ids`, `dados`):

```json
{
  "evento_id": "8e58a228-d529-5ee6-8a6c-5d1603974cee",
  "tipo": "cliente.sinalizou_fechamento",
  "versao": 1,
  "origem": "whatsapp-webhook",
  "ocorrido_em": "2026-12-15T00:00:00.000Z",
  "ids": {},
  "dados": {
    "telefone": "5511987654321",
    "nome": "Maria Silva",
    "texto": "pode fechar",
    "gatilho": "pode_fechar",
    "external_id": "wamid.HBgN...",
    "connection_id": "<uuid de channel_connections>"
  }
}
```

Linha gravada em `public.outbox_events`:

| Coluna | Valor |
| --- | --- |
| `origem` | `whatsapp-webhook` |
| `event_id` | uuid v5 estavel de `connectionId:externalId` (o mesmo `wamid` nunca vira dois eventos) |
| `tipo` | `cliente.sinalizou_fechamento` |
| `payload` | `{ "corpo": "<envelope canonico em string>", "gatilho": "pode_fechar" }` |
| `assinatura` | hex de 64 caracteres de HMAC-SHA256 do `payload.corpo` |
| `algoritmo` | `sha256` |
| `tentativas` | `0` |

`payload.corpo` e a string canonica (chaves ordenadas recursivamente) porque o
`jsonb` do banco reordena chaves: quem verifica assina a string, nao o objeto.
Verificacao pelo consumidor: `HMAC-SHA256(payload.corpo, EVENTOS_HMAC_SECRET)`.

Idempotencia em duas camadas: `event_id` derivado do `wamid` + `Prefer:
resolution=ignore-duplicates` sobre `UNIQUE (origem, event_id)`. Resultado
`duplicado` significa "o fato ja estava na fila" e nao gera segunda linha. Um
segundo dedupe em memoria de 30 minutos, por telefone, evita que o cliente que
repete a frase durante a mesma conversa enfileire de novo — e ele so e marcado
depois de a outbox **confirmar** a gravacao.

## Fail-closed e dead-letter (nada de silencio)

- Sem `EVENTOS_HMAC_SECRET` **nada e gravado** (`status: "sem_segredo"`): assinatura
  inventada e pior que evento ausente, porque passaria a ser aceita como valida.
- Erro de rede, HTTP de erro da outbox ou falha na montagem do envelope vao para
  `public.webhook_failures` (`endpoint = "pode-fechar"`, `event_type =
  cliente.sinalizou_fechamento`, `payload_truncated`, `payload_sha256`,
  `error_message`, `resolved = false`). E a dead-letter que a operacao ve na tela
  de falhas e reprocessa; o log da Edge nao e o registro.
- O dedupe **nao** e marcado quando a gravacao falha: a proxima mensagem do mesmo
  cliente tenta de novo.
- O `warn` no log existe para diagnostico e traz `status`, `eventId` e
  `visivelNaDeadLetter`; a verdade operacional esta na dead-letter.

## Configuracao (Supabase Secrets)

| Variavel | Para que |
| --- | --- |
| `EVENTOS_HMAC_SECRET` | segredo que assina o corpo do evento (mesmo papel do `AI_OUTBOX_HMAC_SECRET` da outbox de IA) |

Sem ela o recurso fica inerte e **cada** sinal vira linha na dead-letter com
motivo `sem_segredo` — o que torna a falta de configuracao visivel em vez de
silenciosa. As antigas `CHAMPIONS_PODE_FECHAR_URL` e `CHAMPIONS_PODE_FECHAR_SECRET`
nao sao mais lidas por nenhuma edge.

## Deteccao

Texto normalizado (minusculas, sem acento, pontuacao trocada por espaco).

Gatilhos: `pode fechar`, `podemos fechar`, `fecha o/esse/este pedido`,
`pode emitir/gerar/mandar/enviar (o) pedido`, `ja pode/podemos fechar|emitir`.

Descartados de proposito:

- negacao explicita: `nao pode fechar`, `nao quero fechar`, `nao e para fechar`,
  `nao fecha`, `ainda nao`;
- objeto que nao e venda logo depois do verbo: `pode fechar a conta`, `pode fechar
  o chamado`, `pode fechar o ticket`, `pode fechar o atendimento`, `pode fechar o
  protocolo` (o cliente esta pedindo para encerrar o atendimento, nao o pedido);
- mensagem sem texto (midia), texto vazio e conversa comum (`bom dia`,
  `pode me mandar o catalogo?`).

O gatilho e conservador porque o efeito e acordar um humano. O falso positivo
custa uma tarefa revisada pelo vendedor; o falso negativo custa uma venda que
ninguem formaliza. A regra foi escrita para errar para o lado revisavel.

### Taxa medida nas conversas de producao (15/12/2026)

Consulta em `messages` (`sender = 'contact'`, `message_type = 'text'`, texto com
"fechar") na base de producao do Zapp:

| medida | valor |
| --- | --- |
| mensagens de contato que citam "fechar" | 371 |
| disparam o evento | 32 (8,6% dessas; 0,03% das 95.522 mensagens da base) |
| contatos distintos | 32 |
| em grupo (`whatsapp_group_id`) | 0 |
| falso positivo confirmado na revisao manual | 0 de 32 |

Os 32 revisados um a um são cliente pedindo para fechar o pedido ("pode fechar",
"podemos fechar nesse valor", "pode fechar 120,00", "pode fechar o pedido de 15
unidades"). Um caso é fornecedor oferecendo fechar o pedido pelo site: continua
sendo ação comercial legítima do vendedor (o pedido existe, muda o canal), então
não conta como ruído. Nenhum caso de contexto não-venda ("fechar a conta",
"fechar o ticket") passou pelo filtro.

## Verificacao

- `supabase/functions/_shared/__tests__/pode-fechar.test.ts` (15 casos): deteccao,
  negacao, contexto nao-venda, `event_id` v5 estavel, envelope, linha da outbox com
  assinatura verificavel por `verifyHmacSignature`, enfileiramento com conflito
  ignorado, `sem_segredo` visivel na dead-letter, outbox 500 sem marcar dedupe,
  erro de rede, ausencia de configuracao e dedupe (por telefone e por janela).
- `supabase/functions/whatsapp-webhook/index.test.ts` casos `(j)` a `(k2)`: entrada
  "pode fechar" enfileira e responde 200 mesmo com a outbox fora do ar; negacao e
  "pode fechar a conta" nao geram evento.

```
deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read \
  --allow-net=127.0.0.1 supabase/functions/_shared/__tests__/pode-fechar.test.ts \
  supabase/functions/whatsapp-webhook/index.test.ts
```

Nao verificado: taxa de falso positivo medida em conversas reais de producao.
