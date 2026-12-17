# E-08 — Remover any explícito

- **Estado**: PARCIAL
- **Em andamento**: PR #3925 (trata deste item; conferir o estado antes de refazer)
- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 3.10 Engenharia (100 etapas Cline, REFACTORING_REPORT, ADRs, audit_report)

## Descrição e origem

Remover any explícito.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.10 Engenharia (100 etapas Cline, REFACTORING_REPORT, ADRs, audit_report)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: etapa 034; issue #374 (253 ocorrências)
- **Existe hoje** (evidência da auditoria): Hoje 49 ocorrências : any/as any fora de testes
- **Falta**: ratchet de any explícito
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Baixo

## Dependências

Nenhuma registrada.

## Critério de aceite

- etapa 034; issue #374 (253 ocorrências)
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Entrega (13/12/2026)

- Gate: `scripts/ci/explicit-any-ratchet.mjs` + `explicit-any-baseline.json`. Conta `: any`, `as any`, `<any>` e `any[]` em `src/`, fora de testes/mocks/vendor-test. Coment?rios s?o removidos antes da contagem.
- Opera??o: `src/` ausente, baseline ileg?vel e varredura vazia s?o falha expl?cita (exit 2) ? mesmo contrato anti-falso-zero do `implicit-any-ratchet`.
- CI: o job `Node CI Scripts` roda `node --test scripts/ci/*.unit.mjs`; o teste `arvore real do repositorio respeita o baseline` ? o gate efetivo, sem step novo no workflow.
- Comando manual: `node scripts/ci/explicit-any-ratchet.mjs` (exit 0 = 47/47).
