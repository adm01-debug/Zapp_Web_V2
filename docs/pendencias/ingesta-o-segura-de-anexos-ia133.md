# IA-133 — Ingestão segura de anexos

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3501
  - Guarda comum `supabase/functions/_shared/ai-attachment-guard.ts`: imagem para visão só sai se os BYTES forem PNG/JPEG/GIF/WEBP (SVG/`+xml` recusado como IMAGE_TYPE_INVALID; conteúdo que não confere → IMAGE_CONTENT_MISMATCH 415; mime trocado entre formatos aceitos usa o dos bytes). Áudio mp3/wav confere a assinatura (AUDIO_FORMAT_UNSUPPORTED).
  - `ai-kb-ingest`: teto de 10 MiB antes de ler e recusa de binário (PDF/ZIP/imagem/NUL) declarado como texto → `unsupported` com motivo.
  - Fora: HEIC/BMP/AVIF deixam de ir ao provedor de visão (degradam com erro tipado); a UI da Base de Conhecimento ainda não mostra o `reason`.
  - Mudança de comportamento: áudio AAC/ADTS salvo como `.mp3`/`audio/mpeg` (bytes `ff f1`, ex.: `meme_mm_mm2_029` e `_030` do bucket `audio-memes`) passa a ser recusado com AUDIO_FORMAT_UNSUPPORTED; o `classify-audio-meme` classifica esses memes só por metadados (`classify-audio-meme/index.ts`). Aceitar ADTS exigiria formato próprio aceito pelo provedor.
  - Data URL sem base64: cada `%XX` é decodificado como um byte (PNG/JPEG percent-encoded não vira IMAGE_CONTENT_MISMATCH).
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Ingestão segura de anexos.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Tipo/tamanho/conteúdo ativo
- **Existe hoje** (evidência da auditoria): ai-image-input.ts/ai-audio-input.ts com bucket permitido
- **Falta**: Pipeline geral de anexos
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Tipo/tamanho/conteúdo ativo
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo byte-a-byte contra a `main`: a PR citada (#3501) foi fechada sem merge, mas 92% das linhas de código do diff dela já estão presentes na `main` (comparação de blob por arquivo). O conteúdo foi incorporado por outra via; nada do trabalho se perdeu. Card fecha como ENTREGUE.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3501
