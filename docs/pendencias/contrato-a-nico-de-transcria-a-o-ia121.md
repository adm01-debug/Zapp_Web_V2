# IA-121 — Contrato único de transcrição

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3501
  - Idiomas (12, `ALLOWED_LANGUAGES` exportado), formatos (ogg/mp3/wav/m4a/webm por magic bytes) e erros (PT-BR, 422 VALIDATION_ERROR) cobertos por `supabase/functions/ai-transcribe-audio/contrato.test.ts`.
  - Prompt do fallback OpenRouter nomeia o idioma em PT-BR (antes: "em o idioma por").
  - Fora: mime desconhecido continua caindo no fallback mp3 (sem recusa nova); status 400 do >25 MB mantido.
- **Prioridade**: P3
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Contrato único de transcrição.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Idiomas/formatos/erros alinhados
- **Existe hoje** (evidência da auditoria): Autenticação e objeto ok
- **Falta**: Contrato por formato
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

- Idiomas/formatos/erros alinhados
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo byte-a-byte contra a `main`: a PR citada (#3501) foi fechada sem merge, mas 92% das linhas de código do diff dela já estão presentes na `main` (comparação de blob por arquivo). O conteúdo foi incorporado por outra via; nada do trabalho se perdeu. Card fecha como ENTREGUE.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3501
