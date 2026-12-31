# Avisos de sistema no chat interno — `aviso-sistema`

Aviso a **colaborador** sai no chat interno do Zapp (decisão do dono, 25/12), não por WhatsApp.
A pessoa recebe num canal próprio, "Avisos do sistema", marcado como **Aviso do sistema**.
WhatsApp com clientes e `external-send-message` não mudam.

## Chamada

```
POST https://tnnnlkbymytvtqngbbqh.supabase.co/functions/v1/aviso-sistema
x-sistema: n8n
x-timestamp: <segundos Unix>
x-webhook-signature: sha256=<hex do HMAC-SHA256 de "${x-timestamp}.${corpo}">
content-type: application/json
```

```json
{
  "titulo": "Fluxo falhou",
  "texto": "O fluxo de estoque parou no passo 3.",
  "chave_de_repeticao": "n8n:fluxo-12:execucao-998",
  "destinatario": { "email": "pessoa@dominio-da-empresa" }
}
```

- `titulo`: até 120 caracteres, uma linha. `texto`: até 700. Sai como texto puro.
- `chave_de_repeticao`: até 120. A mesma chave, do mesmo sistema para a mesma pessoa, não grava de novo.
- `destinatario`: **um** dos dois — `email` (o e-mail de login no Zapp) ou `colaborador_id` (id do DP).
- Não envie senha, chave nem dado pessoal no texto.

Consultar estado (não grava): `{"acao":"consultar","chave_de_repeticao":"...","destinatario":{...}}`.

## Resposta

| HTTP | `resultado` / `erro` | Significado |
|---|---|---|
| 200 | `entregue` | gravado; vem `aviso_id` |
| 200 | `duplicado` | já existia; vêm `aviso_id`, `lido`, `lido_em` |
| 422 | `sem_destinatario` | ninguém ativo (ou mais de um) para o destinatário |
| 404 | `desconhecido` | só na consulta: nada com essa chave |
| 400 | `*_invalido` | campo fora do contrato |
| 401 | `nao_autorizado` | assinatura, carimbo (±5 min) ou sistema |
| 503 | `indisponivel` | repita depois, com a mesma chave |

`entregue` quer dizer que a pessoa tem onde ver: o canal "Avisos do sistema" não pode ser arquivado nem
abandonado, e um aviso novo o reabre se alguém o arquivar direto no banco.

Repetir a chamada é seguro. A cada tentativa gere carimbo e assinatura novos.

## Segredo

Um por sistema emissor, no secret das edges do Zapp: `AVISO_SISTEMA_SEGREDO_<SISTEMA>`
(`x-sistema` em maiúsculas: `AVISO_SISTEMA_SEGREDO_N8N`, `AVISO_SISTEMA_SEGREDO_PROMO_360`).
Mínimo 32 caracteres; dois separados por vírgula durante a rotação. Sem segredo a porta recusa tudo.
O mesmo valor fica como segredo de servidor do emissor; nunca em repositório, chat ou mural.
Sistema novo = segredo novo, sem deploy de código.

## `colaborador_id`

Depende do espelho `external_collaborators.dp_colaborador_id`, que a produção ainda não tem
preenchido. Até a sincronização com o DP existir, use `email`; por id responde `sem_destinatario`.
