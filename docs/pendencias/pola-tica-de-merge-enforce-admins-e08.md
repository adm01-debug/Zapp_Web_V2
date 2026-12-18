# E08 — Política de merge / enforce_admins
- **Estado**: DIVERGENTE
- **Em andamento**: PR #3925 (trata deste item; conferir o estado antes de refazer)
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
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: DIVERGENTE
<!-- origem 3844 --> - **Falta**: Marcar com evidência adm.
<!-- origem 3844 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3970 --> - **Em andamento**: PR #3925 (trata deste item; conferir o estado antes de refazer)
- **Estado**: ENTREGUE — política aplicada e conferida na API do GitHub
- **Estado**: IMPLEMENTADO (reverificado em 15/12/2026)
- **Falta**: — (evidência de administrador coletada; ver "Conferência de 15/12/2026")
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
## Conferência de 15/12/2026
- **Estado**: `IMPLEMENTADO` — política aplicada, lida ao vivo com credencial de administrador
  (a auditoria de 12/10 só tinha 403), e **bypass de admin comprovadamente inexistente**.
- `gh api repos/adm01-debug/Zapp_Web_V2/branches/main/protection` (15/12/2026):
  `enforce_admins.enabled = true`, `required_status_checks.strict = true`,
  `required_status_checks.contexts = ["🏗️ Build","🔎 TypeCheck","✅ CI Gate (required check)","Replay local das migrations"]`,
  `required_pull_request_reviews = null` (0 aprovações exigidas),
  `allow_force_pushes.enabled = false`, `allow_deletions.enabled = false`, `restrictions = null`.
- Confere com o baseline versionado em `scripts/ci/github-settings-baseline.json`
  (`branch_protection_main`: `strict:true`, `enforce_admins:true`,
  `required_approving_review_count:0`, `allow_force_pushes:false`, mesmos 4 checks).
- **Prova de "merge sem bypass"**: nesta mesma data, `gh pr merge <n> --admin` em PR com os
  checks obrigatórios ainda `QUEUED` **falhou** com
  `GraphQL: 3 of 4 required status checks have not succeeded: 2 expected.` — administrador não
  é exempto, o que é exatamente o efeito de `enforce_admins: true`. O token de admin serviu só
  para **ler** a política (escopo `administration`), que é o que faltava ao card.
- Ver o card irmão `pola-tica-de-merge-enforce-admins-me07.md` — mesmo item, mesma evidência.
<!-- origem 3963 --> - **Estado**: DIVERGENTE
<!-- origem 3963 --> - **Falta**: Marcar com evidência adm.
<!-- origem 4034 --> - **Estado**: ENTREGUE — política aplicada e conferida na API do GitHub
<!-- origem 4034 --> - **Falta**: nada
<!-- origem 4034 --> - **Verificação byte-a-byte**: conferido em 13/12/2026 com token admin — `gh api repos/adm01-debug/Zapp_Web_V2/branches/main/protection` devolve **`enforce_admins: true`**, `strict: true`, 0 aprovações exigidas e 4 checks obrigatórios (`🏗️ Build`, `🔎 Typecheck`, `✅ CI Gate (required check)`, `Replay local das migrations`). Bate com `scripts/ci/github-settings-baseline.json`.
<!-- origem 4034 --> ## Conclusão da conferência (13/12/2026)
<!-- origem 4034 --> A auditoria de 12/10 marcava "leitura ao vivo 403" — o token usado não tinha `administration: read`. Com leitura autenticada, a política **está aplicada**: `enforce_admins: true` (nem admin mergeia sem os checks) e os 4 checks obrigatórios batem com o baseline versionado. Não há merge com bypass.
