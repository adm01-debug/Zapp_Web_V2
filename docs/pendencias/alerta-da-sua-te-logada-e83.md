# E83 — Alerta da suíte logada

- **Estado**: ✅ ENTREGUE (verificado em 15/12/2026) — run verde do `e2e-logado.yml` na `main` (`49461430632`, `8cbaf4ca0`)

- **Atualização 07/12/2026**: o código do alerta está correto e presente —
  `.github/workflows/e2e-logado.yml:177` usa `(failure() || cancelled()) && …`, que cobre o
  timeout (`cancelled`), e o contrato `scripts/ci/marcador-specs.unit.mjs` passa **9/9** nesta
  branch. O que trava o item é o mesmo do E09: falta um run **verde** do `e2e-logado.yml` na
  `main` depois da #3535 (mergeada 02/12). Medição bloqueada nesta sessão por
  `HTTP 403 rate limit exceeded` da API do GitHub. Sem prova do run, o item fica aberto por falta
  de evidência, não por defeito.
- **Prioridade**: P0
- **Anexo**: 07 · **Seção**: 3.1 PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01 (vigente)

- **Atualização 12/12/2026**: o alerta disparou corretamente e abriu issue — mas com
  **"0 teste(s) quebrado(s)"**, porque o resumo público não tinha caso reprovado: a falha era do
  `apt-get update` (403 do `packages.microsoft.com`, exit 100) antes de qualquer spec. O alerta
  está correto; o barulho vinha da infraestrutura. Com a **PR #3867** esse caminho deixa de
  existir. Continua faltando apenas o run verde que fecha o item, junto com E09/SL-006.

- **Regressão encontrada em 02/12/2026**: a suíte logada voltou a morrer. Último run verde na
  `main`: 29/11 10:33 UTC (`3a12cbb`). A partir de 30/11 **todos** os runs do grupo
  `authenticated` falham em `restore-versioned-routine-owners` com
  `[ownership] reason: sql-process-failed` — nenhum teste chega a rodar. Causa: a
  `20261127200000_pd79_outbound_post_started.sql` entrou na `main` em 29/11 21:54 BRT (#3433) e
  redefiniu `claim_outbound_message` e `mark_outbound_post_started` sem atualizar os SHA256
  cravados em `scripts/e2e-isolated/routine-ownership.mjs`. Corrigido na PR #3535. Este item só
  volta a ser "pronto" com um run verde do `e2e-logado.yml` na `main` depois daquele merge.


- **Evidência (28/11/2026)**: a causa era `if: failure()`, que não cobre job encerrado por `timeout-minutes` (a conclusão vira `cancelled`) — era exatamente o caso sem alerta. Corrigido para `(failure() || cancelled()) && steps.checkout.outcome == 'success' && github.ref == 'refs/heads/main'` (PR #3442), com o contrato `scripts/ci/marcador-specs.unit.mjs` atualizado e 9/9 passando.

## Descrição e origem

Alerta da suíte logada.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.1 PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01 (vigente)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: Issue [e2e-logado] em falha, fecha ao recuperar
- **Existe hoje** (evidência da auditoria): e2e-logado.yml:220-221 passo com if: failure(); run cancelado por timeout não é failure → nenhuma issue aberta (lista de issues abertas não tem [e2e-logado])
- **Falta**: Tratar cancelled()/timeout como falha no alerta
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Suíte morta há 9 dias sem nenhum aviso

## Dependências

E09

## Critério de aceite

- Issue [e2e-logado] em falha, fecha ao recuperar
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Fechamento (15/12/2026, verificado)

O run `e2e-logado.yml` da `main` voltou **verde** — `49461430632`, `8cbaf4ca0`, 15/12/2026 04:14 UTC — com os tres shards `authenticated-*` e os dois `deslogado-*` em `success`. Era a unica prova pendente deste item.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ⚠️ REABERTO (02/12/2026) — era ✅ JÁ PRONTO em 28/11/2026
<!-- origem 3963 --> - **Estado**: ⚠️ REABERTO (02/12/2026) — era ✅ JÁ PRONTO em 28/11/2026
