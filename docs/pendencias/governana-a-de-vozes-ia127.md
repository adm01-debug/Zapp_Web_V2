# IA-127 — Governança de vozes

- **Estado**: ✅ ENTREGUE (reverificado em 05/12/2026 — SL-008)
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Governança de vozes.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Vozes autorizadas, dono, revogação
- **Existe hoje** (evidência da auditoria): Criação exige admin/supervisor (elevenlabs-voice-design/index.ts:76-86); voice_id livre em TTS/STS (_shared/schemas.ts:169)
- **Falta**: Allowlist de vozes
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Uso de voz clonada não autorizada

## Dependências

Nenhuma registrada.

## Critério de aceite

- Vozes autorizadas, dono, revogação
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Veredicto (05/12/2026) — já entregue, doc estava defasado

A allowlist que este item pedia **existe e está ativa** em
`supabase/functions/_shared/schemas.ts` (bloco SL-008, "achado B4"):

- `ELEVENLABS_VOICE_IDS` — lista **fechada** de 12 vozes, espelhando o catálogo da
  interface (`VoiceSelector.tsx` + `ElevenLabsDialogue.tsx`);
- `ELEVENLABS_TTS_MODEL_IDS` (`eleven_v3`, `eleven_flash_v2_5`) e o modelo único de STS —
  fecha também o custo, que o achado citava;
- `isAllowedElevenLabsVoiceId()` barra qualquer `voice_id`/`voiceId` fora da lista, aplicado
  em TTS, TTS-stream e STS (`schemas.ts:347`, `:323`, `:333`);
- `tests/contracts/schemas.contract.test.ts` falha se a interface ganhar voz que não esteja
  na lista — é a guarda anti-regressão.

O comentário do próprio código registra o antes: "o cliente escolhia `voiceId`/`modelId`/
`voice_id` livremente (qualquer texto de até 100 caracteres)". Ou seja, o "Falta: allowlist de
vozes" do estado conferido pela auditoria deixou de valer.

Nada a implementar. Dono/revogação continuam por papel (criação exige admin/supervisor em
`elevenlabs-voice-design/index.ts:76-86`).
