# E33 — Fechar alerta CodeQL #13

- **Estado**: DIVERGENTE
- **Em andamento**: PR #3911 (trata deste item; conferir o estado antes de refazer)
- **Estado**: IMPLEMENTADO (reverificado em 15/12/2026)
- **Prioridade**: P2
- **Anexo**: 07 · **Seção**: 3.1 PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01 (vigente)

## Descrição e origem

Fechar alerta CodeQL #13.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.1 PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01 (vigente)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: validation.ts sem stack ao cliente; alerta fixed
- **Existe hoje** (evidência da auditoria): Code Scanning (API): #13 aberto (_shared/validation.ts:146) e #31 novo na mesma classe (validation.ts:211, 05/10)
- **Falta**: — (corrigido em `main`; ver "Conferência de 15/12/2026")
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Conferência de 15/12/2026

- **Estado**: `IMPLEMENTADO` — os dois alertas citados pela auditoria não existem mais, e o código confere.
- `supabase/functions/_shared/validation.ts:148-151` — `errorResponse()` troca o corpo por
  `'Internal server error'` sempre que `status >= 500` (e registra o detalhe só no
  `console.error` da `:149`); não devolve mais `String(error)`/stack ao chamador. Era este o
  padrão dos alertas #13 (`validation.ts:146`) e #31 (`validation.ts:211`).
- `gh api repos/adm01-debug/Zapp_Web_V2/code-scanning/alerts?state=open` (15/12/2026) — os
  alertas abertos são **#72–#97**, todos em `.github/workflows/**`,
  `.claude/hooks/session-start.sh` e `scripts/ci/ci-local-lib.mjs`; **nenhum** em
  `supabase/functions/_shared/validation.ts`. #13 e #31 estão fechados.
- Alerta aberto remanescente de outra classe, fora deste card: **#72
  `js/incomplete-sanitization` em `scripts/ci/ci-local-lib.mjs:752`** — registrar em card
  próprio se for tratado.

## Camadas afetadas

functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Edge pode devolver detalhe interno de erro a quem chama

## Dependências

Nenhuma registrada.

## Critério de aceite

- validation.ts sem stack ao cliente; alerta fixed
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3963 --> - **Estado**: DIVERGENTE
<!-- origem 3963 --> - **Falta**: Corrigir as duas linhas e confirmar fixed
