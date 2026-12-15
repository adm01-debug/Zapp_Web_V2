# E13 — Settings guard

- **Estado**: ENTREGUE (reverificado em 12/12/2026) — funcional e verde; resta um ponto cego de permissão, não de código
- **Reverificado (12/12/2026)**: `settings-guard.yml` está **verde desde 04/12/2026** — 8 runs seguidos com
  `conclusion=success` (47369791721, 47541269340, 47672317663, 47914576046, 48142486729, 48677846847,
  48905736103 e o de 12/12). O alarme falso de "7 divergências" morreu com a #W04
  (`scripts/ci/github-settings-guard.mjs:212-229`: campo `null`/ausente é ponto cego, nunca divergência) e o
  contrato `node --test scripts/ci/github-settings-guard.unit.mjs` cobre o caso.
- **Gap que sobra (decisão de dono, não de engenharia)**: `merge.*` (`allow_squash_merge`,
  `allow_merge_commit`, `allow_rebase_merge`, `allow_auto_merge`, `delete_branch_on_merge`) continua ponto
  cego: o `GET /repos` só devolve esses campos para token com permissão **push/admin**, e o
  `SETTINGS_GUARD_TOKEN` é `administration: read`. Enquanto o PAT não ganhar `administration: write` (ou um
  GitHub App entrar no lugar), uma regressão de "squash only" não é detectada pelo guard. O baseline já
  declara esses campos em `nao_verificavel_automaticamente` — a cobertura não é fingida.
- **Reverificado (09/12/2026)**: o alarme falso foi eliminado (`scripts/ci/github-settings-guard.mjs:212-229` trata campo `null` como ponto cego; `node --test scripts/ci/github-settings-guard.unit.mjs`: 24/24) e o PAT `SETTINGS_GUARD_TOKEN` está ativo (`.github/workflows/settings-guard.yml:62`; log do run 48142486729 de 08/12: "Leitura administrativa: SETTINGS_GUARD_TOKEN", branch protection OK).
  Lacuna: `merge/repo` segue ponto cego, pois o token não lê esses campos (`github-settings-guard.mjs:226-227 (a mensagem está na linha 227)`: "o token nao tem permissao push/admin para le-los"); uma regressão de squash only ou auto-merge (baseline em `scripts/ci/github-settings-baseline.json`, chave `merge`) não é detectada. O texto abaixo é o da auditoria original e pode estar defasado em relação a este parágrafo.
- **Prioridade**: P1
- **Anexo**: 07 · **Seção**: 3.1 PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01 (vigente)

## Descrição e origem

Settings guard.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.1 PLANO_GITHUB_ACTIONS_100_ETAPAS_2026-10-01 (vigente)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: Guard que detecta regressão e abre issue
- **Existe hoje** (evidência da auditoria): settings-guard.yml + scripts/ci/github-settings-guard.mjs:118-128: checarRepo compara campos de merge que o GITHUB_TOKEN recebe null → "7 divergências" falsas; API: 34/34 runs failure, 0 sucesso; issue #1854 com 27 comentários
- **Falta**: Tratar null como "NÃO VERIFICÁVEL" (como já faz para 403) ou usar token/App com administration:read
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Alarme falso a cada 6 h: ninguém mais olha; uma regressão real de proteção da main passaria despercebida

## Dependências

E36 (identidade com escopo adm.)

## Critério de aceite

- Guard que detecta regressão e abre issue
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- recuperado de r4047 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: ENTREGUE (reverificado em 12/12/2026) — funcional e verde; resta um ponto cego de permissão, não de código
- **Reverificado (12/12/2026)**: `settings-guard.yml` está **verde desde 04/12/2026** — 8 runs seguidos com
  `conclusion=success` (47369791721, 47541269340, 47672317663, 47914576046, 48142486729, 48677846847,
  48905736103 e o de 12/12). O alarme falso de "7 divergências" morreu com a #W04
  (`scripts/ci/github-settings-guard.mjs:212-229`: campo `null`/ausente é ponto cego, nunca divergência) e o
  contrato `node --test scripts/ci/github-settings-guard.unit.mjs` cobre o caso.
- **Gap que sobra (decisão de dono, não de engenharia)**: `merge.*` (`allow_squash_merge`,
  `allow_merge_commit`, `allow_rebase_merge`, `allow_auto_merge`, `delete_branch_on_merge`) continua ponto
  cego: o `GET /repos` só devolve esses campos para token com permissão **push/admin**, e o
  `SETTINGS_GUARD_TOKEN` é `administration: read`. Enquanto o PAT não ganhar `administration: write` (ou um
  GitHub App entrar no lugar), uma regressão de "squash only" não é detectada pelo guard. O baseline já
  declara esses campos em `nao_verificavel_automaticamente` — a cobertura não é fingida.

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: ENTREGUE (reverificado em 12/12/2026) — funcional e verde; resta um ponto cego de permissão, não de código
- **Reverificado (12/12/2026)**: `settings-guard.yml` está **verde desde 04/12/2026** — 8 runs seguidos com
  `conclusion=success` (47369791721, 47541269340, 47672317663, 47914576046, 48142486729, 48677846847,
  48905736103 e o de 12/12). O alarme falso de "7 divergências" morreu com a #W04
  (`scripts/ci/github-settings-guard.mjs:212-229`: campo `null`/ausente é ponto cego, nunca divergência) e o
  contrato `node --test scripts/ci/github-settings-guard.unit.mjs` cobre o caso.
- **Gap que sobra (decisão de dono, não de engenharia)**: `merge.*` (`allow_squash_merge`,
  `allow_merge_commit`, `allow_rebase_merge`, `allow_auto_merge`, `delete_branch_on_merge`) continua ponto
  cego: o `GET /repos` só devolve esses campos para token com permissão **push/admin**, e o
  `SETTINGS_GUARD_TOKEN` é `administration: read`. Enquanto o PAT não ganhar `administration: write` (ou um
  GitHub App entrar no lugar), uma regressão de "squash only" não é detectada pelo guard. O baseline já
  declara esses campos em `nao_verificavel_automaticamente` — a cobertura não é fingida.
