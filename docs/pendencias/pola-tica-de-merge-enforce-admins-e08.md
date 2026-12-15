# E08 — Política de merge / enforce_admins

- **Estado**: ENTREGUE — política aplicada e conferida na API do GitHub
- **Prioridade**: P3
- **Anexo**: 07 · **Seção**: 3.2 PLANO_MELHORIAS_50_ETAPAS_2026-09-20 e PLANO_CORRECOES_50_ETAPAS_2026-09-16

## Descrição e origem

Política de merge / enforce_admins.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.2 PLANO_MELHORIAS_50_ETAPAS_2026-09-20 e PLANO_CORRECOES_50_ETAPAS_2026-09-16).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: Decisão aplicada + merge sem bypass
- **Existe hoje** (evidência da auditoria): github-settings-baseline.json:9-11 declara enforce_admins: true, approvals 0; checkboxes abertos; leitura ao vivo 403
- **Falta**: nada
- **Verificação byte-a-byte**: conferido em 13/12/2026 com token admin — `gh api repos/adm01-debug/Zapp_Web_V2/branches/main/protection` devolve **`enforce_admins: true`**, `strict: true`, 0 aprovações exigidas e 4 checks obrigatórios (`🏗️ Build`, `🔎 Typecheck`, `✅ CI Gate (required check)`, `Replay local das migrations`). Bate com `scripts/ci/github-settings-baseline.json`.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

token adm.

## Critério de aceite

- Decisão aplicada + merge sem bypass
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conclusão da conferência (13/12/2026)

A auditoria de 12/10 marcava "leitura ao vivo 403" — o token usado não tinha `administration: read`. Com leitura autenticada, a política **está aplicada**: `enforce_admins: true` (nem admin mergeia sem os checks) e os 4 checks obrigatórios batem com o baseline versionado. Não há merge com bypass.

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Estado**: DIVERGENTE  <!-- main -->
- **Falta**: Marcar com evidência adm.  <!-- main -->
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).  <!-- main -->

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: DIVERGENTE
<!-- origem 3942 --> - **Falta**: Marcar com evidência adm.
<!-- origem 3942 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3970 --> - **Em andamento**: PR #3925 (trata deste item; conferir o estado antes de refazer)
