# M-E13 — Concurrency em todos os workflows

- **Estado**: IMPLEMENTADO (12/12/2026)
- **Prioridade**: P3
- **Anexo**: 07 · **Seção**: 3.2 PLANO_MELHORIAS_50_ETAPAS_2026-09-20 e PLANO_CORRECOES_50_ETAPAS_2026-09-16

## Descrição e origem

Concurrency em todos os workflows.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.2 PLANO_MELHORIAS_50_ETAPAS_2026-09-20 e PLANO_CORRECOES_50_ETAPAS_2026-09-16).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: concurrency em 100 %
- **Existe hoje** (evidência da auditoria): talkx-status-regen.yml sem concurrency (grep 0)
- **Falta**: Adicionar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Reverificação 12/12/2026

Contagem direta (`grep -c '^concurrency:'` nos 26 arquivos de `.github/workflows/`): 23 já
tinham bloco; 3 não tinham — `e2e-baselines.yml`, `notifica-falha-main.yml`,
`vercel-env-cleanup.yml`. Os 3 receberam bloco nesta PR, cada um com a semântica do seu risco:

- `e2e-baselines.yml`: `group: e2e-baselines-${{ github.event.inputs.projeto }}`,
  `cancel-in-progress: false` — duas execuções concorrentes escrevem na MESMA branch
  `automation/e2e-baselines-*`; cancelar no meio entregaria PR com metade das imagens.
- `notifica-falha-main.yml`: `group: notifica-falha-main-${{ github.event.workflow_run.id }}`,
  `cancel-in-progress: true` — dois runs do mesmo workflow original abririam duas issues.
- `vercel-env-cleanup.yml`: `group: vercel-env-cleanup`, `cancel-in-progress: false` —
  operação destrutiva por dispatch; concorrente leria o mesmo inventário.

`actionlint` nos 3: sem avisos. Contagem final: 26 de 26 workflows com bloco `concurrency`
(há ainda `.github/workflows/talkx-status-regen.yml` citado pela auditoria de 12/10, hoje
com bloco).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Runs simultâneos do placar

## Dependências

Nenhuma registrada.

## Critério de aceite

- concurrency em 100 %
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).