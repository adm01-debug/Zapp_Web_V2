# E05 — Zero issues de alerta

- **Estado**: PARCIAL
- **Prioridade**: P2
- **Anexo**: 07 · **Seção**: 3.1 PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01 (vigente)

## Descrição e origem

Zero issues de alerta.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.1 PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01 (vigente)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: #1342/#888 fechadas, 0 issues de alerta
- **Existe hoje** (evidência da auditoria): #1454 [types-sync] aberta com 62 comentários (>20, viola a regra do CLAUDE.md "Issues de alerta"); #1854 com 27
- **Falta**: Fechar e reabrir limpas; resolver causa
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Ruído esconde alerta real

## Dependências

Nenhuma registrada.

## Critério de aceite

- #1342/#888 fechadas, 0 issues de alerta
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Reverificação 12/12/2026

- Issues de alerta abertas acima do limite de 20 comentários: **#3639** `[falha-main] E2E logado falhou na main` (68) e **#3439** `[falha-main] DB Guard (offline) falhou na main` (62). Também abertas: #3636 (12), #3460 (5), #3462 (2), #3461 (2), #3369 (2).
- Causa da #3639 rastreada: `apt-get update` do mirror `packages.microsoft.com` devolvendo **403** derrubava o passo "Preparar ferramentas TLS" antes de qualquer spec (runs 48941148835, 48909664603, 48898447704). Correção na PR #3867.
- Rotação automática (fecha e reabre limpa após 20 comentários) implementada na PR #3820 (`fix(ci): rotaciona issue de falha-main após 20 comentários`), ainda não mergeada.
- Continua **PARCIAL**.

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
## Reverificação 12/12/2026
- Issues de alerta abertas acima do limite de 20 comentários: **#3639** `[falha-main] E2E logado falhou na main` (68) e **#3439** `[falha-main] DB Guard (offline) falhou na main` (62). Também abertas: #3636 (12), #3460 (5), #3462 (2), #3461 (2), #3369 (2).
- Causa da #3639 rastreada: `apt-get update` do mirror `packages.microsoft.com` devolvendo **403** derrubava o passo "Preparar ferramentas TLS" antes de qualquer spec (runs 48941148835, 48909664603, 48898447704). Correção na PR #3867.
- Rotação automática (fecha e reabre limpa após 20 comentários) implementada na PR #3820 (`fix(ci): rotaciona issue de falha-main após 20 comentários`), ainda não mergeada.
- Continua **PARCIAL**.
