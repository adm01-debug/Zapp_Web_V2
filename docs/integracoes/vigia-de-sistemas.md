# Vigia de sistemas — `vigia-sistemas`

De hora em hora (minuto 23) o Zapp pergunta a cada sistema da lista se ele está vivo e avisa o TI
(`ti@promobrindes.com.br`) no chat interno e por e-mail. Hoje a lista só tem o **Finance**.

O sistema vigia as próprias rotinas; aqui se percebe quando ele, ou o vigia dele, para.

## O que o sistema precisa responder

`GET` público ou com acesso combinado, em até 10 segundos, sem dado financeiro nem de pessoa:

```json
{ "agora": "<hora do banco>",
  "rotinas": [{ "nome": "agendador", "limite_minutos": 10, "pausada": false,
                "ultima_boa": "<hora ou null>", "ultima_tentativa": "<hora ou null>" }] }
```

Um campo `status` na resposta é ignorado: ele muda quando um serviço de terceiro falha.

## Quando avisa

| Situação | Aviso | Repete |
|---|---|---|
| Não responde em 3 tentativas, HTTP de erro ou resposta fora do combinado | a qualquer hora | 24 h |
| Rotina grave (`graves` em `index.ts`) além do limite | a qualquer hora | 24 h |
| Outra rotina além do limite | a partir das 7h | 7 dias |
| Rotina que tentou e nunca deu certo | igual à linha dela | igual |
| Rotina que nunca rodou | só depois de 24 h | igual |
| Voltou ao normal | uma vez | — |
| Sem `agora` e sem `rotinas`, antes da primeira leitura boa | nada: ainda não foi ligado | — |
| Sem `agora` e sem `rotinas`, depois dela | igual a fora do ar | 24 h |

Rotina com `pausada: true` não gera aviso. Aviso que falha num canal é tentado de novo na ronda
seguinte, com a mesma chave, sem duplicar no outro. Se os dois falharem juntos, a ronda responde
erro 500. A memória fica em `vigia_estado`.

## Incluir outro sistema

Uma linha em `SISTEMAS` (`supabase/functions/vigia-sistemas/index.ts`). Sem banco, sem segredo novo.
