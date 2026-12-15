# E13 — Settings guard

- **Estado**: PARCIAL (reverificado em 15/12/2026)
- **Reverificado (15/12/2026)**: rodado de verdade em 14/12 (run 49235982025, main): Leitura administrativa: SETTINGS_GUARD_TOKEN (environment perimetro-leitura), ranch protection: OK, ctions/workflow permissions/selected actions/rulesets/environments: OK e **merge/repo: NAO VERIFICAVEL** com Perimetro com 1 ponto(s) cego(s). Ou seja: os **7 campos merge.* do baseline nunca foram conferidos** por CI, e security_and_analysis (secret scanning) também não — o PAT do environment lê branch protection, mas não tem push/admin no repositório.
  Duas correções nesta rodada (scripts/ci/github-settings-guard.mjs):
  1. **W18 — leitura de merge.* pelo GraphQL**: Repository.squashMergeAllowed / mergeCommitAllowed / rebaseMergeAllowed / autoMergeAllowed / deleteBranchOnMerge / squashMergeCommitTitle / squashMergeCommitMessage devolvem os mesmos 7 valores do baseline e respondem a token sem push/admin. O REST continua como fonte principal; o GraphQL cobre só o que o REST não devolveu, e se ele também não devolver o campo continua "não verificável" — nunca vira divergência (teste: GraphQL sem escopo mantém ponto cego e sai 0).
  2. **Defeito real corrigido**: checarRepo fazia eturn antecipado na cegueira parcial e **pulava em silêncio** a conferência security_and_analysis (W14). Agora o W14 é avaliado sempre e os campos de segurança não lidos entram na lista de ponto cego em vez de desaparecerem.
  
ode --test scripts/ci/github-settings-guard.unit.mjs: **27/27** (3 casos novos W18).
  **Lacuna que permanece**: security_and_analysis (secret scanning / push protection) não existe no GraphQL e exige token com push/admin; enquanto o SETTINGS_GUARD_TOKEN não tiver esse escopo, esses 2 campos seguem como ponto cego declarado (antes: silenciosamente não conferidos).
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