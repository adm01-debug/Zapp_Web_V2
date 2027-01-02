# IA-124 — Transcrição automática controlada

- **Estado**: IMPLEMENTADO (31/12/2026 — funcionando em produção com DeepSeek)

> **Medição de 31/12/2026** (produção, só leitura): de 22/12 a 30/12, 233 de 233 áudios de
> clientes foram transcritos (`ai_usage_logs`, `provider=deepseek`, `status=success`). O bloqueio
> por credencial descrito abaixo é histórico. Restam cerca de 5.840 áudios antigos (4.805 `failed`
> e 1.035 `unavailable`), recuperáveis por `ai-transcribe-audio/retomada.ts`, que está desligada:
> depende da flag `ia.transcricao.retomada` e de decisão do dono, por ter custo (teto de US$ 4).
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Transcrição automática controlada.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Dedupe, orçamento por serviço
- **Existe hoje** (evidência da auditoria): Webhook marca processing e retranscreve sem checar se já existe (evolution-webhook-messages.ts:726-747)
- **Falta**: Dedupe + orçamento
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
- **Estado real medido em produção** (07/12/2026, `tnnnlkbymytvtqngbbqh`):
  - `messages` com `message_type='audio'`: **4.944 com `media_url`** e 57 sem.
  - `transcription_status`: **4.637 `failed`**, **352 `pending`**, **0 `completed`**, **0 `processing`**, **0 `unavailable`**.
  - O zero em `unavailable` prova que a versão corrigida do handler (que grava `unavailable` quando os
    dois provedores recusam a credencial) **ainda não está em produção**: o que roda é o código antigo.
  - Reprodução direta contra a Edge, com um áudio real da Storage: `POST /functions/v1/ai-transcribe-audio`
    → **HTTP 502** `{"error":"Não foi possível transcrever o áudio: nenhum provedor de transcrição aceitou a chamada."}`
  - **Causa**: `ELEVENLABS_API_KEY` e `OPENROUTER_API_KEY` inválidas/expiradas no projeto. O próprio fonte
    registra a série: `ai-transcribe-audio/index.ts:507-513` — *"Produção 14/11 → 02/12: 5.331 chamadas,
    100% HTTP 401 nos DOIS provedores e zero transcrições"*.
  - O laço se retroalimenta: `failed` é reivindicável pela trava do webhook, então cada entrega nova tenta de
    novo uma chave que ninguém aceita (~600 chamadas/dia). O código novo corta isso gravando `unavailable`
    (terminal, não reivindicável) — `evolution-webhook-messages.ts` e `ai-transcribe-audio/index.ts:513-522`.
- **O que falta e é do dono**: trocar as duas chaves no painel do Supabase (sem elas nenhum áudio é transcrito).
- **Onde o defeito aparece para o usuário**: `src/components/inbox/AudioMessagePlayer.tsx:122` já trata
  `unavailable` e mostra o botão de tentar de novo — o tratamento existe, a credencial é que não.

## Medição de 13/12/2026 (produção `tnnnlkbymytvtqngbbqh`)

O que mudou em relação à medição de 07/12:

- `messages` com `message_type='audio'`: **5.622**, todas com `media_url`. `transcription_status`:
  **4.804 `failed`**, **436 `unavailable`**, **382 `pending`**, **0 `completed`**.
- **O código novo ESTÁ em produção.** Reproduzi direto contra a Edge com um áudio real da Storage
  (`POST /functions/v1/ai-transcribe-audio`, `messageId=54f9d085-…`): HTTP **502**
  `{"error":"Não foi possível transcrever o áudio: nenhum provedor de transcrição aceitou a chamada."}`
  e a linha terminou em **`unavailable`** — antes de 13/12 esse estado tinha zero ocorrências. Ou seja, a
  versão que marca terminal (não reivindicável) subiu; o que resta é credencial.
- **Prova da recusa, do próprio ledger** (`ai_usage_logs`, `function_name='ai-transcribe-audio'`,
  14/11 → 13/12): **7.241 chamadas, 0 `success`** — 4.333 `elevenlabs_http_401` (`provider=elevenlabs`)
  e 2.908 `openrouter_http_401` (`provider=openrouter`, `fallback_from=elevenlabs_http_401`).
- **Efeito no negócio**: 5.622 áudios recebidos, **zero transcritos em quatro meses**. O atendente abre o
  áudio e transcreve de ouvido; a promessa de transcrição automática não existe para quem usa.

## Entregue em 13/12/2026

- **Alerta de credencial recusada** — `src/components/settings/ai-providers/AIProviderCredentialAlert.tsx`,
  montado em `AIProvidersManager.tsx` acima do painel de saúde. Lê `ai_usage_logs` numa janela declarada de
  30 dias, agrupa por **provedor** (a chave é do provedor: uma chave recusada derruba todas as funções que a
  usam), separa 401/403 de falha operacional (429/500/timeout não pedem troca de chave) e mostra chamadas,
  intervalo e recursos afetados. Antes disso, o painel de saúde olhava 24 h e o problema, com semanas de
  duração, aparecia só como "alguns erros" — ninguém via a causa.
- Teste: `src/components/settings/ai-providers/__tests__/AIProviderCredentialAlert.test.tsx` (9 casos:
  agrupamento por provedor, 401 só no texto, 429/500 fora, sem linhas, erro de leitura não se passa por
  "nada a alertar").
- **Dedupe e orçamento por serviço** (o "Falta" original do card) já estão na `main`:
  `evolution-webhook-messages.ts:1637-1640` (`processing` + `.or(transcription_status.is.null,in.(pending,failed))`)
  e o teto `servicePerMinute` em `_shared/ai-auth.ts`.

## Pendente para o dono (situação de 13/12/2026; superada pela medição de 31/12)

1. Trocar `ELEVENLABS_API_KEY` e `OPENROUTER_API_KEY` nos secrets das Edge Functions (painel do Supabase).
   Sem isso nenhuma transcrição funciona, por nenhum dos dois provedores.
2. Depois da troca, reprocessar os **382 `pending`** e os **436 `unavailable`** — são áudios reais de clientes
   que nunca foram transcritos e voltam a ser reivindicáveis com a credencial válida.
3. A mesma `ELEVENLABS_API_KEY` alimenta `elevenlabs-tts`, `elevenlabs-tts-stream`, `elevenlabs-dialogue`,
   `elevenlabs-sfx`, `elevenlabs-agent-token` e `voice-changer`: a troca conserta as seis de uma vez.


## Camadas afetadas

functions, integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Reentrega do webhook paga duas vezes

## Dependências

Nenhuma registrada.

## Critério de aceite

- Dedupe, orçamento por serviço
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (Dedupe) · BLOQUEADO (credencial dos provedores)
<!-- origem 3904 --> - **Estado**: IMPLEMENTADO (dedupe, orçamento e alerta de credencial) · BLOQUEADO (credencial dos provedores)
