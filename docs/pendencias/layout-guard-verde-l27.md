# L27 — layout-guard verde

- **Estado**: ENTREGUE
- **Prioridade**: P3
- **Anexo**: 06 · **Seção**: 3.9 Correção de layout (30) e tipografia (100)

## Descrição e origem

layout-guard verde.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.9 Correção de layout (30) e tipografia (100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: 0 violações
- **Existe hoje** (evidência da auditoria): node scripts/ui-audit/layout-guard.mjs → 1 violação: TasksModule.tsx flex flex-col h-full gap-4
- **Falta**: Corrigir
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Possível faixa morta em Tarefas

## Dependências

Nenhuma registrada.

## Critério de aceite

- 0 violações
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Verificacao final ? 14/12/2026

A unica violacao citada pela auditoria (`TasksModule.tsx flex flex-col h-full gap-4`)
nao existe mais: o modulo de tarefas migrou para `src/vendor/promo-tarefas/` e o
guard passou a avaliar a arvore atual.

- `node scripts/ui-audit/layout-guard.mjs` -> `layout-guard: 0 violations across 54 view files`
- cobre o criterio de aceite do card (0 violacoes), sem alteracao de UI nesta rodada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
