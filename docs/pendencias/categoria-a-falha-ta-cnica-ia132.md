# IA-132 — Categoria × falha técnica

- **Estado**: ENTREGUE — PARCIAL
- **Prioridade**: P3
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Categoria × falha técnica.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Estados distintos de falha
- **Existe hoje** (evidência da auditoria): Áudio-meme devolve degraded (classify-audio-meme/index.ts:111); sticker/emoji devolvem outros
- **Falta**: Estado de falha nos 3
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Biblioteca "Outros" cheia de falhas

## Dependências

Nenhuma registrada.

## Critério de aceite

- Estados distintos de falha
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Os tres classificadores ja devolvem `state` + `error_code` no payload, sem transformar falha tecnica em categoria:

- `supabase/functions/classify-emoji/index.ts:151,167,202,213` — `unknown`, `input_error`, `provider_error`, `low_confidence`.
- `supabase/functions/classify-sticker/index.ts:179,190,222,233` — os mesmos quatro estados.
- `supabase/functions/classify-audio-meme/index.ts:64-77,99` — `degraded:true` + `state` + `error_code`, com o comentario explicito de que falha tecnica NAO vira categoria.

Nenhuma linha de codigo alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
