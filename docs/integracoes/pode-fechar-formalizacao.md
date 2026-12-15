# "Pode fechar" no WhatsApp -> formalizacao da venda

Implementado em 15/12/2026 (TAREFA do coordenador de 14/12/2026, mural linha 110).

Regra de negocio do contrato "ORCAMENTO E VENDA FECHADA" (mural, 14/12/2026):
venda fechada e **sempre** por e-mail, e o e-mail de formalizacao sai da conta
corporativa do vendedor. **WhatsApp nao formaliza.** O Zapp e apenas o canal onde
o cliente responde "pode fechar"; quem formaliza o pedido e o Champions, dono do
pedido, do closer e do e-mail.

Este documento cobre **so** a parte do Zapp: detectar o sinal e avisar o dono da
formalizacao. Nao existe criacao de pedido, nem envio de e-mail ao cliente, nem
mudanca de estagio no CRM por causa deste aviso.

## O que o Zapp faz

1. `supabase/functions/whatsapp-webhook/index.ts`, no laco de entrada de mensagem,
   depois de `ingest_inbound_message` ter gravado a mensagem com sucesso.
2. `supabase/functions/_shared/pode-fechar.ts` (`detectarPodeFechar`) classifica o
   texto do cliente. Sem gatilho, nada acontece.
3. Havendo gatilho, `avisarFormalizacao` faz **um** POST no dono da formalizacao.
   O aviso roda fora do caminho da resposta: usa `EdgeRuntime.waitUntil` quando
   disponivel, e no teste local e aguardado para poder ser observado.
4. Falha do aviso **nunca** vira erro para a Meta: a mensagem ja foi ingerida, e
   um 5xx faria a Meta reentregar o lote inteiro. O motivo fica em log
   (`warn`/`error`) com `externalId` da mensagem.

## Contrato com o Champions

```
POST {CHAMPIONS_PODE_FECHAR_URL}
x-zapp-secret: {CHAMPIONS_PODE_FECHAR_SECRET}
content-type: application/json

{
  "evento": "venda.pode_fechar.v1",
  "telefone": "5511987654321",
  "nome": "Maria Silva",
  "texto": "pode fechar",
  "externalId": "wamid.HBgN...",
  "connectionId": "<uuid de channel_connections>",
  "recebidoEm": "2026-12-15T00:00:00.000Z"
}
```

- `2xx` = Champions aceitou: aciona o closer e reenvia o e-mail de formalizacao.
- Qualquer outro status = o Zapp registra e **nao** marca o aviso como feito; se o
  cliente repetir a frase, uma nova tentativa acontece.
- O texto vai integral (ate onde a Meta entregou): o Champions pode reconhecer
  variacoes sem depender do recorte do Zapp.

## Configuracao (Supabase Secrets)

| Variavel | Para que |
| --- | --- |
| `CHAMPIONS_PODE_FECHAR_URL` | endpoint do Champions que recebe o aviso |
| `CHAMPIONS_PODE_FECHAR_SECRET` | segredo enviado em `x-zapp-secret` |

**Sem as duas**, o Zapp nao chama ninguem (`status: "desligado"`) e o atendimento
segue normal — o recurso fica inerte ate o Champions confirmar o contrato e as
variaveis entrarem no projeto. Sem segredo o Zapp tambem nao chama: nao existe
chamada sem autenticacao.

## Deteccao

Texto normalizado (minusculas, sem acento, pontuacao trocada por espaco).

Gatilhos: `pode fechar`, `podemos fechar`, `fecha o/esse/este pedido`,
`pode emitir/gerar/mandar/enviar (o) pedido`, `ja pode/podemos fechar|emitir`.

Descartados de proposito:

- negacao explicita: `nao pode fechar`, `nao quero fechar`, `nao e para fechar`,
  `nao fecha`, `ainda nao`;
- mensagem sem texto (midia), texto vazio e conversa comum (`bom dia`,
  `pode me mandar o catalogo?`).

O gatilho e conservador porque a acao e um aviso humano, nao um efeito automatico
no pedido. Repeticao do mesmo cliente em ate 30 minutos gera **um** aviso
(dedupe por telefone em memoria do isolate); outro cliente avisa na hora.

## Verificacao

- `supabase/functions/_shared/__tests__/pode-fechar.test.ts` — deteccao, negacao,
  falso positivo, corpo do contrato, segredo no header, fail-open sem env, HTTP de
  erro, erro de rede, dedupe por telefone e por janela.
- `supabase/functions/whatsapp-webhook/index.test.ts` casos `(j)` e `(k)` — a
  entrada "pode fechar" gera o aviso e responde 200 mesmo com o aviso falhando; a
  negacao nao gera aviso.

```
deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read \
  --allow-net=127.0.0.1 supabase/functions/_shared/__tests__/pode-fechar.test.ts \
  supabase/functions/whatsapp-webhook/index.test.ts
```
