# Antivírus dos anexos (E019)

Todo anexo do WhatsApp passa por veredito **antes** de ir para o bucket `whatsapp-media`.
A Edge `file-security-scanner` consulta um **ClamAV próprio**; nenhum arquivo vai a terceiros.
O VirusTotal foi descartado: a API pública proíbe uso comercial e compartilha o que é enviado.

## Situação (25/12/2026)

- ClamAV instalado como stack `clamav` no servidor de produção, atrás do Traefik, só a rota
  `/v2/scan`, com senha. Testado direto: arquivo limpo liberado, EICAR detectado (HTTP 406),
  senha errada recusada (401).
- `CLAMAV_SCAN_URL` e `CLAMAV_SCAN_AUTH` gravados nos segredos da Edge. O endereço e a senha
  não ficam no repositório.
- Falta: depois do deploy, enviar o EICAR pelo chat (deve ser bloqueado, sem objeto no bucket
  e sem mensagem).

## Como reinstalar (nesta ordem)

1. Escolher o servidor e confirmar **4 GB de RAM livres** (`free -h`).
2. Criar o domínio (registro DNS apontando para o servidor).
3. Publicar `docs/security/clamav/docker-compose.yml` como stack, com as variáveis do cabeçalho.
   A versão está fixada em `0.7.1` (`CLAMAV_REST_TAG` troca).
4. Gravar os segredos da Edge (nunca no repositório nem em chat):
   `supabase secrets set CLAMAV_SCAN_URL=https://<dominio> CLAMAV_SCAN_AUTH=<usuario>:<senha>`
5. Merge da PR e confirmar o run do `deploy-functions.yml`.
6. Enviar o arquivo de teste EICAR pelo chat: deve ser bloqueado, sem objeto no bucket e sem mensagem.

## Vereditos

| Veredito | HTTP | Envia? | Quando |
| --- | --- | --- | --- |
| `limpo` | 200 | sim | ClamAV respondeu 200 com tudo `OK` |
| `malicioso` | 422 | não | ClamAV encontrou assinatura |
| `indisponivel` | 503 | não | fora do ar, timeout, credencial recusada, resposta inesperada, URL sem HTTPS |
| `liberado_com_aviso` | 200 | sim, com aviso | **só** antivírus não configurado (acima de 100 MiB o próprio Supabase recusa o pedido e o envio é bloqueado) |

Depois de ligado, se o antivírus cair, **o envio de anexos para** até ele voltar.
Limite: 30 verificações por minuto por usuário (cada anexo é uma).

## O que o antivírus NÃO cobre

- Arquivos **recebidos** de clientes, áudio gravado, chat da equipe, Talk X e biblioteca de mídia.
- A verificação é pedida pela tela: quem grava direto no bucket não passa por ela.
- Zip com senha e zip com compressão LZMA passam como limpos.

## Vigia e registro

- Fluxo n8n `ZAPP - vigia do antivirus de anexos`: a cada 5 minutos manda o EICAR ao ClamAV; se
  não vier "detectado", falha e aciona o aviso central de falha (e-mail da TI). O aviso depende
  da cota do Resend: em 25/12/2026 os envios estavam falhando.
- Cada arquivo bloqueado grava em `audit_logs` (`attachment_blocked_by_antivirus`) com usuário,
  conversa, assinatura e tamanho. Sem nome nem conteúdo do arquivo.
