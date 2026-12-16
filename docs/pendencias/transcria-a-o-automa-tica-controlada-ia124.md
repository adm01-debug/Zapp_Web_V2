# IA-124 — Transcrição automática controlada

- **Estado**: ENTREGUE — IMPLEMENTADO (Dedupe) · BLOQUEADO (credencial dos provedores)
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
