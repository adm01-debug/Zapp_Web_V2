# B4 — Allowlist de vozes/modelos TTS

- **Estado**: ✅ JÁ PRONTO (28/11/2026)
- **Prioridade**: P1
- **Evidência (28/11/2026)**: `_shared/schemas.ts:245` define `isAllowedElevenLabsVoiceId` sobre `ELEVENLABS_VOICE_SET` e `:277/:291` aplicam o refine no zod; `:249-255` fecham tambem os modelos TTS e STS.

- **Anexo**: 02 · **Seção**: 3.2 Registro de achados IA-003 / lacunas IA-004 (residuais)

## Descrição e origem

Allowlist de vozes/modelos TTS.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.2 Registro de achados IA-003 / lacunas IA-004 (residuais)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Lista fechada
- **Existe hoje** (evidência da auditoria): voice_id livre (_shared/schemas.ts:155,169)
- **Falta**: Allowlist
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Voz/modelo caro escolhido pelo navegador

## Dependências

Nenhuma registrada.

## Critério de aceite

- Lista fechada
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).