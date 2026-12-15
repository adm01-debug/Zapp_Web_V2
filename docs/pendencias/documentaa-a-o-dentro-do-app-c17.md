# C-17 — Documentação dentro do app

- **Estado**: ENTREGUE (revisto em 10/12/2026)
  - "Carrinho de compras" e "Hook do carrinho" saíram do catálogo (`featuresSectionsData.ts`, seção 13): não existem no app.
  - Mantidos por existirem: CSAT 1-5 (`useCSAT.ts`) e "Agendar mensagem" — cron `dispatch-scheduled-messages` ativo em produção (SELECT em `cron.job`, 01/12/2026).
  - Fora: o envio automático da pesquisa CSAT ao cliente não tem emissor (nenhuma edge chama `claim_due_csat_surveys`); o catálogo não anuncia esse envio, então não foi mexido.
- **Prioridade**: P2
- **Anexo**: 08 · **Seção**: 5. Achados fora dos planos (varredura de código)

## Descrição e origem

Documentação dentro do app.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (5. Achados fora dos planos (varredura de código)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: —
- **Existe hoje** (evidência da auditoria): Ver divergência 18 (featuresSectionsData.ts:143-155,220,382-399)
- **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
- **Nota**: PR #3520 mergeada (`d8956015c52b`, `merged=true`), commit ancestral de `origin/main`.
- **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.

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

<!-- recuperado de r4034 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: ENTREGUE (13/12/2026 — PR #3520 na main; remoção conferida no código)
  - Conferido em 13/12/2026: "Carrinho de compras" e "Hook do carrinho" não estão mais no catálogo e há teste que trava a ausência (`src/components/docs/__tests__/featuresSectionsData.test.ts:152`); "Agendar mensagem para envio futuro" segue listado (:222).

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: ENTREGUE (revisto em 10/12/2026)
- **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
- **Nota**: PR #3520 mergeada (`d8956015c52b`, `merged=true`), commit ancestral de `origin/main`.
- **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.
