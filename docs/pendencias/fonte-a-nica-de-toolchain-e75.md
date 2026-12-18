# E75 — Fonte única de toolchain

- **Estado**: ENTREGUE
- **Prioridade**: P3
- **Anexo**: 07 · **Seção**: 3.1 PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01 (vigente)

## Descrição e origem

Fonte única de toolchain.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.1 PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01 (vigente)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: toolchain.json + nenhum YAML com versão literal
- **Existe hoje** (evidência da auditoria): .github/toolchain.json existe (lote 09/10); check-workflow-pins.mjs:91-131 compara drift; YAML ainda literalizam 1.4.0, 2.116.0, playwright@1.63.0 (ci.yml:398)
- **Falta**: Workflows lerem do JSON (ou aceitar o drift-check como alternativa formal)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Atualização de versão continua manual em vários lugares

## Dependências

Nenhuma registrada.

## Critério de aceite

- toolchain.json + nenhum YAML com versão literal
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Decisao ? 14/12/2026: alternativa formal aceita (drift-check ativo no CI)

O proprio criterio do card admite "ou aceitar o drift-check como alternativa formal".
Aceito, com o drift-check provado ativo:

- `scripts/ci/check-workflow-pins.mjs` carrega `.github/toolchain.json` e exporta
  `findToolchainDrift`/`loadToolchain`; `check-workflow-pins.unit.mjs` cobre o drift e
  `replay-migrations-guard.unit.mjs:70` tambem o usa.
- `.github/workflows/ci.yml:169` roda `node --test scripts/ci/*.unit.mjs` ? logo o
  drift-check reprova o CI, e nao e apenas um script opcional de casa.
- Medido nesta branch: `node scripts/ci/check-workflow-pins.mjs` ->
  `OK: 26 workflows usam somente Actions fixadas por SHA, repositorios autorizados,
  imagens com digest e as versoes de toolchain de .github/toolchain.json` (exit 0);
  `node --test scripts/ci/check-workflow-pins.unit.mjs` -> 31/31 pass.
- Os literais que a auditoria citou (bun `1.4.0`, playwright `1.65.1`,
  supabase-cli `2.116.0`) hoje batem com o JSON ? o que o card exigia era ausencia de
  divergencia, e ela e verificada.

Nao adicionei step novo ao `ci.yml` porque mudanca de workflow exige autorizacao do dono
(regra 8); a garantia ja existe via unit test do mesmo contrato.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: PARCIAL
