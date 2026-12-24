# Segredo da varredura de anexos (E019)

O envio de anexo no WhatsApp passa por veredito antivírus **antes** de o arquivo ser
gravado no bucket `whatsapp-media`. Quem faz a consulta é a edge
`supabase/functions/file-security-scanner` (contrato `file-security-scanner@v1`).

## Segredo

| Nome | Onde vive | O que faz |
| --- | --- | --- |
| `VIRUSTOTAL_API_KEY` | secret da Edge Function (`supabase secrets set`) | chave da API do VirusTotal usada na consulta por hash e no upload para análise |

Regras:

1. A chave **nunca** sai da edge. Não entra no front (`VITE_*` vai para o bundle e é
   pública), não entra em log, não entra na resposta HTTP e não entra em `audit_logs`.
2. O corpo da requisição carrega **só** o contrato e a carga em base64. Nome do
   arquivo, caminho no bucket e id do contato ficam fora da edge — não há como
   vazarem para log ou trilha.
3. Chave exposta em chat, print ou commit = rotacionar no painel do provedor e
   atualizar o secret.

## Vereditos (falha fechada)

| Veredito | HTTP | Envia? | Quando |
| --- | --- | --- | --- |
| `limpo` | 200 | sim | hash conhecido, nenhum motor acusou |
| `malicioso` | 422 | não | 1+ motor acusou malicioso |
| `suspeito` | 422 | não | 1+ motor acusou suspeito |
| `indisponivel` | 503 | não | provedor fora do ar, timeout, 5xx, 429, laudo ainda sem motor, payload fora do contrato, arquivo novo enviado para análise |
| `liberado_com_aviso` | 200 | sim, com aviso na tela | **só** segredo ausente, segredo recusado (401/403) ou arquivo acima de 32 MiB |

Qualquer erro que não seja "recurso ausente declarado" é falha técnica e **bloqueia**.
O atendente vê o motivo na tela; o arquivo não chega ao Storage e nenhuma mensagem
é criada.

## Limites operacionais

- Rate limit: 5 verificações por minuto por usuário (limiter persistente +
  local). Acima disso: 429 com `Retry-After`.
- Limite de upload direto do VirusTotal: 32 MiB. Arquivos maiores são liberados
  **com aviso** (o provedor não aceita a carga).
- Arquivo novo gasta 1 requisição de análise + 1 de upload por envio; use a
  cota do plano contratado com isso em mente.

## Como conferir depois do deploy

1. Configure o secret: `supabase secrets set VIRUSTOTAL_API_KEY=<chave>`.
2. Faça deploy da função: `supabase functions deploy file-security-scanner`.
3. Envie o arquivo de teste **EICAR** (`eicar.org`, 68 bytes, inofensivo por
   definição e detectado por todos os motores) pelo chat. Esperado: toast de
   bloqueio, nada no bucket `whatsapp-media` e nenhuma mensagem criada.
4. Sem o secret configurado: o mesmo envio passa com aviso "verificação antivírus
   não está configurada neste ambiente".

## Alternativa offline

Para operar sem custo de API por arquivo, trocar o provedor por um serviço
`clamd` interno mantendo o mesmo contrato `file-security-scanner@v1` (a edge é o
único ponto a mudar).
