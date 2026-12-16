# E87 — Quarentena E2E formal

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 07 · **Seção**: 3.1 PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01 (vigente)

## Descrição e origem

Quarentena E2E formal.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.1 PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01 (vigente)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: quarantine.json + fixme com prazo
- **Existe hoje** (evidência da auditoria): e2e/quarantine.json vazio; 39 test.fixme/test.skip soltos em e2e/.spec.ts (ex.: navegacao-modulos.spec.ts:1018, busca-global-paleta.spec.ts:249-320)
- **Falta**: ~~Mover fixmes para a quarentena com issue/prazo~~ — mecanismo completo já existia antes da auditoria (PR #1823, 03/10/2026): e2e/quarantine.js (schema com prazo), scripts/ci/check-quarantine.mjs (valida e falha se vencido), playwright.config.ts aplica testIgnore nos specs listados, scripts/ci/check-quarantine.unit.mjs roda no CI real (rodei agora: 86/86 passaram). Lista vazia hoje é o estado correto (nenhum spec merece quarentena); único test.fixme restante (telefonia.spec.ts:297) está travado em decisão de produto (discagem internacional), não em falta de mecanismo.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Defeitos conhecidos sem dono nem prazo

## Dependências

Nenhuma registrada.

## Critério de aceite

- quarantine.json + fixme com prazo
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
