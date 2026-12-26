# Contratos das Edge Functions

## Formato único de erro de validação (HTTP 422)

Toda falha de validação de payload responde `422 Unprocessable Entity` com:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Payload inválido: um ou mais campos falharam na validação.",
    "fields": [
      { "path": "message", "message": "Mensagem é obrigatória", "code": "invalid_type" }
    ]
  }
}
```

- `path` usa dot-notation (`script.0.text`); erro de raiz usa `(root)`.
- `code` é o código do Zod (`invalid_type`, `too_small`, `invalid_enum_value`, ...).
- Fonte: `validationErrorResponse()` em `supabase/functions/_shared/schemas.ts`.
- Erros de **auth** (401/403), **rate limit** (429) e **negócio** continuam nos formatos atuais — 422 é exclusivo de validação de payload.
- JSON malformado também é 422, com `path: "(root)"`.
- Regra que o schema não expressa (FormData, query string) usa `rejectField()` em `supabase/functions/_shared/request-contracts.ts`, mesmo envelope.
- No front, `parseEdgeError`/`edgeErrorText` (`src/lib/invokeEdge.ts`) leem esse envelope.

## Versionamento de contrato (webhooks)

- Header `x-contract-version: 2` seleciona v2; ausência ou qualquer outro valor = **v1** (default, retrocompatível).
- Toda resposta 422 ecoa `x-contract-version` para debug.
- Implementação: `supabase/functions/_shared/contracts.ts` (`getContractVersion`, `parseVersioned`).

| Webhook | v1 (default) | v2 |
|---|---|---|
| `evolution-webhook` | exige `event` + `instance`; `data` opcional; passthrough | + `data` obrigatório como objeto |
| `elevenlabs-webhook` | objeto JSON qualquer (passthrough) | exige `type` ou `event_type` |
| `whatsapp-webhook` | payload inválido é confirmado com 200 + `warning` (a Meta reenviaria o lote) | 422; exige `object: whatsapp_business_account` e `entry` não vazio |
| `external-send-message` | 400 com `{ "error": "texto" }`, formato lido pelos sistemas já integrados | 422 com a lista de campos, validado por ação |
| `gmail-webhook` | payload inválido é confirmado com 200 + `error` (o Pub/Sub reenviaria para sempre) | 422 com a lista de campos |
| `integration-messages` | códigos nomeados (`invalid_number`, `media_invalid`, …) que o cliente já mapeia | 422 com a lista de campos; os códigos de envio não mudam |
| `talkx-link` (conversão, POST) | 400 em texto e 422 `invalid_value`, como os emissores já integrados esperam | 422 com a lista de campos, só depois da assinatura |

Eventos **desconhecidos** da Evolution continuam ACKados com 200 nas duas versões (decisão deliberada: evitar retry storm da Evolution GO).

## Depreciação de versão

1. Anunciar sunset → definir `V1_SUNSET` (ISO date) em `contracts.ts`.
2. Respostas v1 que usam `contractHeaders`/`withContractHeaders` passam a emitir headers `Deprecation: true` + `Sunset: <data>` (RFC 8594) sem mudança de comportamento.
3. Após a data: trocar o default de `getContractVersion` para 2 em um minor.
4. Testes de compatibilidade em `tests/contracts/webhooks-versioning.contract.test.ts` garantem que payloads v1 seguem aceitos durante toda a janela.

## Rodando os testes de contrato

```sh
npm run test:contracts   # vitest run --config vitest.contracts.config.ts
```

Cobrem formato de erro, negociação de versão, retrocompatibilidade v1/v2 e, por schema, payload válido / campo ausente / tipo incorreto / valor vazio. Schema novo sem caso reprova (`schemas` e `request-contracts`).

## Cobertura por função

`tests/contracts/edge-validation-coverage.contract.test.ts` classifica toda Edge Function: valida pelo envelope 422 ou é isenta, com o motivo. Função nova fora dos dois grupos reprova o teste.
