# C-17 — Documentação dentro do app
- **Estado**: ENTREGUE (13/12/2026 — PR #3520 na main; remoção conferida no código)
  - "Carrinho de compras" e "Hook do carrinho" saíram do catálogo (`featuresSectionsData.ts`, seção 13): não existem no app.
  - Mantidos por existirem: CSAT 1-5 (`useCSAT.ts`) e "Agendar mensagem" — cron `dispatch-scheduled-messages` ativo em produção (SELECT em `cron.job`, 01/12/2026).
  - Fora: o envio automático da pesquisa CSAT ao cliente não tem emissor (nenhuma edge chama `claim_due_csat_surveys`); o catálogo não anuncia esse envio, então não foi mexido.
  - Conferido em 13/12/2026: "Carrinho de compras" e "Hook do carrinho" não estão mais no catálogo e há teste que trava a ausência (`src/components/docs/__tests__/featuresSectionsData.test.ts:152`); "Agendar mensagem para envio futuro" segue listado (:222).
- **Prioridade**: P2
- **Anexo**: 08 · **Seção**: 5. Achados fora dos planos (varredura de código)
## Descrição e origem
Documentação dentro do app.
> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (5. Achados fora dos planos (varredura de código)).
## Estado real conferido
- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: —
- **Existe hoje** (evidência da auditoria): Ver divergência 18 (featuresSectionsData.ts:143-155,220,382-399)
- **Falta**: (revisto 10/12/2026) A fusão em main do PR #3520 (commit d8956015c5, confirmado via `gh api repos/adm01-debug/Zapp_Web_V2/pulls/3520` → merged=true, merged_at=2026-12-02T05:32:11Z, base.ref=main) e a remoção de "Carrinho de compras"/"Hook do carrinho" da seção 13…
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
## Camadas afetadas
UI
## Regras de negócio aplicáveis
Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
## Raio de impacto
Usuário/gestor acredita em funcionalidade inexistente
## Dependências
Nenhuma registrada.
## Critério de aceite
- —
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL (revisto em 10/12/2026)
<!-- origem 3853 --> - **Estado**: ENTREGUE (revisto em 10/12/2026)
<!-- origem 3853 --> - **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
<!-- origem 3853 --> - **Nota**: PR #3520 mergeada (`d8956015c52b`, `merged=true`), commit ancestral de `origin/main`.
<!-- origem 3853 --> - **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.
<main perdedor> - **Estado**: ENTREGUE (revisto em 10/12/2026)
<main perdedor> - **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
<main perdedor> - **Nota**: PR #3520 mergeada (`d8956015c52b`, `merged=true`), commit ancestral de `origin/main`.
<main perdedor> - **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.
<!-- origem 3963 --> - **Estado**: PARCIAL (revisto em 10/12/2026)
<!-- origem 4013 --> - **Estado**: ENTREGUE (revisto em 10/12/2026)
<!-- origem 4013 --> - **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
<!-- origem 4013 --> - **Nota**: PR #3520 mergeada (`d8956015c52b`, `merged=true`), commit ancestral de `origin/main`.
<!-- origem 4013 --> - **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.
