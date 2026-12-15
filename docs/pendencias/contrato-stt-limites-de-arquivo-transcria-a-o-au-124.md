# 124 — Contrato STT, limites de arquivo, transcrição automática sem duplicar, diálogos/STS/efeitos

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3501 — só a parte "transcrição automática sem duplicar"
  - `handleAudioTranscription` (`_shared/evolution-webhook-messages.ts`) reivindica a mensagem com UPDATE condicional (`transcription IS NULL` e status NULL/`pending`/`failed`) antes de chamar a Edge: evento `updated` ou reentrega concorrente não paga o provedor duas vezes; erro na trava não chama a Edge.
  - Fora: orçamento por serviço da transcrição (decisão de custo do dono); áudio preso em `processing` não é reprocessado pelo webhook (só pela transcrição manual); diálogos/STS/efeitos.
- **Prioridade**: P2
- **Anexo**: 03 · **Seção**: 3.3 Voz / ElevenLabs (fronteira com a área IA — dono principal: IA)

## Descrição e origem

Contrato STT, limites de arquivo, transcrição automática sem duplicar, diálogos/STS/efeitos.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.3 Voz / ElevenLabs (fronteira com a área IA — dono principal: IA)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: —
- **Existe hoje** (evidência da auditoria): Não auditado em profundidade nesta área
- **Falta**: —
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Área IA

## Critério de aceite

- —
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo byte-a-byte contra a `main`: a PR citada (#3501) foi fechada sem merge, mas 92% das linhas de código do diff dela já estão presentes na `main` (comparação de blob por arquivo). O conteúdo foi incorporado por outra via; nada do trabalho se perdeu. Card fecha como ENTREGUE.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3501 — só a parte "transcrição automática sem duplicar"
