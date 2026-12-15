# Y09 — E2E navegação, tarefas/quadro, busca global

- **Estado**: PARCIAL
- **Prioridade**: P2
- **Anexo**: 07 · **Seção**: 3.9 Achados de segurança de 07/10 (Y24–Y29) — tratamento previsto no §5 do plano de qualidade

## Descrição e origem

E2E navegação, tarefas/quadro, busca global.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.9 Achados de segurança de 07/10 (Y24–Y29) — tratamento previsto no §5 do plano de qualidade).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Rodar no CI
- **Existe hoje** (evidência da auditoria): specs existem, mas caem no catch-all chromium-authenticated do e2e-logado (que não conclui)
- **Falta**: ~~Projeto próprio deslogado no ci.yml~~ — fechado para tarefas/quadro (já tinha projeto `chromium` deslogado em ci.yml) e para busca global (`busca-global-paleta.spec.ts` somado ao `testMatch` do projeto `chromium`, que já roda em ci.yml:575, e excluído do catch-all `chromium-authenticated`). Falta real remanescente: `e2e/navegacao-modulos.spec.ts` exige Supabase local via Docker (scripts/e2e-isolated) e só roda por dispatch manual (e2e-logado-isolado.yml) — decisão de custo/arquitetura de rodar backend descartável em todo PR, fora do escopo de diff mínimo.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Cobertura só no papel

## Dependências

E09

## Critério de aceite

- Rodar no CI
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Reverificação 12/12/2026

- `e2e/navegacao-modulos.spec.ts` existe (94 KB) e **roda** na suíte logada: `playwright.config.ts:137` define o projeto `chromium-authenticated` e o `testIgnore` dele (l.138) não exclui esse spec; `.github/workflows/e2e-logado.yml:51-57` o executa nos shards `authenticated-1-of-3 … 3-of-3`.
- A afirmação "só roda por dispatch" está desatualizada. O que falta é o conjunto local seedado (8 abas) e os 22 comportamentos por clique — o critério de aceite do item.
- Continua **PARCIAL** pelo critério de aceite, não por falta de spec.

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
## Reverificação 12/12/2026
- `e2e/navegacao-modulos.spec.ts` existe (94 KB) e **roda** na suíte logada: `playwright.config.ts:137` define o projeto `chromium-authenticated` e o `testIgnore` dele (l.138) não exclui esse spec; `.github/workflows/e2e-logado.yml:51-57` o executa nos shards `authenticated-1-of-3 … 3-of-3`.
- A afirmação "só roda por dispatch" está desatualizada. O que falta é o conjunto local seedado (8 abas) e os 22 comportamentos por clique — o critério de aceite do item.
- Continua **PARCIAL** pelo critério de aceite, não por falta de spec.
