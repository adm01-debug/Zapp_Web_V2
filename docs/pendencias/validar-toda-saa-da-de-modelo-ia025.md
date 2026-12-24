# IA-025 — Validar toda saída de modelo

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3506
  - classify-audio-meme: resposta vazia ou categoria fora da lista sai como `basis: 'none'`, `state: 'low_confidence'`, `error_code` EMPTY_RESPONSE/INVALID_CATEGORY (antes virava `outros` como conclusão); sucesso traz `state: 'ok'`.
  - ai-transcribe-audio: resposta do provedor validada por `TranscriptionProviderOutput` (zod); `text` ausente ou não-string grava `failed` e devolve 502 — texto vazio (áudio sem fala) continua `completed`. voice-agent: argumentos da ferramenta validados por `VoiceAgentRawOutput`; JSON quebrado ou ação fora da lista sai com `state: 'invalid_output'`.
  - Fora: o front não exibe `state` do voice-agent (processTranscript só usa action/response); reclassificação em lote de áudio-meme com falha do provedor sem `state` segue o comportamento antigo.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Validar toda saída de modelo.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Schema por capacidade, inclusive classificadores/voz
- **Existe hoje** (evidência da auditoria): parseModelOutput nas funções de texto; classify-sticker/emoji degradam para outros sem estado de falha (classify-sticker/index.ts:143,154,183,211)
- **Falta**: Cobrir classificadores e voz
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Classificação falha vira "Outros" como se fosse resultado

## Dependências

Nenhuma registrada.

## Critério de aceite

- Schema por capacidade, inclusive classificadores/voz
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3506) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3506
