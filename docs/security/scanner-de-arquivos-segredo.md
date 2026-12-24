# Antivírus dos anexos (E019)

Todo anexo do WhatsApp passa por veredito **antes** de ir para o bucket `whatsapp-media`.
A Edge `file-security-scanner` consulta um **ClamAV próprio**; nenhum arquivo vai a terceiros.
O VirusTotal foi descartado: a API pública proíbe uso comercial e compartilha o que é enviado.

## Falta para ligar (nesta ordem)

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
| `liberado_com_aviso` | 200 | sim, com aviso | **só** antivírus não configurado ou arquivo acima de 32 MiB |

Depois de ligado, se o antivírus cair, **o envio de anexos para** até ele voltar.
Limite: 5 verificações por minuto por usuário.
