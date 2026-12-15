# B4 — Allowlist de vozes/modelos TTS

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.2 Registro de achados IA-003 / lacunas IA-004 (residuais)

## Descrição e origem

Allowlist de vozes/modelos TTS.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.2 Registro de achados IA-003 / lacunas IA-004 (residuais)).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`NÃO IMPLEMENTADO`) vinha da auditoria de
12/10/2026 e **não foi reverificado desde então**. A entrega foi feita depois, por outra
sessão, e o documento ficou para trás.

- **Lacuna que o documento declarava**: Allowlist
- **Prova de hoje**: A lacuna 'voice_id livre' não existe mais. supabase/functions/_shared/schemas.ts:272-285 define ELEVENLABS_VOICE_IDS (12 vozes, lista fechada), :288 ELEVENLABS_TTS_MODEL_IDS, :291 ELEVENLABS_STS_MODEL_IDS e :303-313 os validadores. Está LIGADA nas 4 edges que escolhem voz/modelo: elevenlabs-tts/index.ts:21 e elevenlabs-tts-stream/index.ts:22 (ElevenLabsTTSSchema, schemas.ts:332-334 com refine), elevenlabs-dialogue/index.ts:65 (ElevenLabsDialogueSchema, schemas.ts:347) e elevenlabs-sts/index.ts:101 (resolveElevenLabsStsInputs, que recusa ANTES de chamar o provedor). As 4 estão no supabase/deployment-manifest.json (linhas 2049, 2070, 1965, 2027) e o contrato tests/contracts/schemas.contract.test.ts:275 varre a lista.

Conferido por reverificação com refutação adversarial: a afirmação "já está pronto" foi
submetida a duas lentes independentes (ligação ponta a ponta e cobertura do escopo) e
**nenhuma conseguiu derrubá-la**. Um item cujo componente existisse sem estar ligado, ou
cuja entrega cobrisse só parte do critério de aceite, teria voltado para "ainda falta".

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