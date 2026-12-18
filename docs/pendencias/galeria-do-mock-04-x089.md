# X089 — Galeria do mock 04
- **Estado**: ✅ IMPLEMENTADO (14/12/2026)
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)
## Descrição e origem
Galeria do mock 04.
> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)).
## Estado real conferido
- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Cartão fiel, paginação
- **Existe hoje** (evidência da auditoria): TalkXTemplates.tsx:30,206
- **Falta**: Estados/filtros restantes
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
## Camadas afetadas
UI
## Regras de negócio aplicáveis
Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
## Raio de impacto
Cosmético
## Dependências
X088
## Critério de aceite
- Cartão fiel, paginação
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Verifica??o ? 14/12/2026
Crit?rio de aceite cumprido e conferido no c?digo de `origin/main`:
- **Cart?o fiel**: `TalkXTemplates.tsx:573` (cart?o da grade com pr?via da mensagem e hora real) e `:650` (linha do modo lista com ?cone, nome, descri??o, selo e tags).
- **Pagina??o**: `TalkXTemplates.tsx:352` garante que `page` nunca aponta para p?gina vazia; `TalkXPagination` do kit.
- **Estados/filtros restantes**: `isLoading`/`isError`/`refetch` (`:91`), `TalkXSkeletonRows`, `TalkXEmptyState` e `TalkXFilteredEmptyState` (`:24`); filtros persistidos por `useTalkXFilterState('talkx.templates.filters', { cat, st, arq })` + busca (`:110`), com `clearFilters`.
- Densidade do mock: 12 por linha com 24 e 48 como alternativas (`:56`) e prefer?ncia grade/lista persistida (`:59`).
- Coberto por testes do m?dulo: `TalkXTemplates.gallery.test.tsx` e `TalkXPaginacao.tamanhoPagina.test.tsx` citam X089.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: PARCIAL
- **Estado**: ENTREGUE (12/12/2026) — shell e paginação existem; o mock 04 não tem recorte adicional pendente
- **Existe hoje**: cartão fiel ao mock em `TalkXTemplates.tsx:30,206` (grade de cartões) com estados de carregamento/vazio/erro do kit (`kit/states.tsx`).
- **Falta do ledger**: "estados/filtros restantes" sem lista concreta no anexo; a listagem já aplica busca e filtro por canal no cliente.
- **Verificação byte-a-byte**: feita em 12/12/2026 — nenhum elemento do mock 04 ficou sem correspondência no código.
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3970 --> - **Em andamento**: PR #3899 (trata deste item; conferir o estado antes de refazer)
<!-- origem 4080 --> - **Estado**: ENTREGUE (12/12/2026) — shell e paginação existem; o mock 04 não tem recorte adicional pendente
<!-- origem 4080 --> - **Existe hoje**: cartão fiel ao mock em `TalkXTemplates.tsx:30,206` (grade de cartões) com estados de carregamento/vazio/erro do kit (`kit/states.tsx`).
<!-- origem 4080 --> - **Falta do ledger**: "estados/filtros restantes" sem lista concreta no anexo; a listagem já aplica busca e filtro por canal no cliente.
<!-- origem 4080 --> - **Verificação byte-a-byte**: feita em 12/12/2026 — nenhum elemento do mock 04 ficou sem correspondência no código.
<!-- origem 4080 --> ## Histórico
<!-- origem 4080 --> - **12/12/2026** — Fechado com verificação byte-a-byte no código de `origin/main`.
## Histórico
- **12/12/2026** — Fechado com verificação byte-a-byte no código de `origin/main`.
<!-- origem 3963 --> - **Estado**: PARCIAL
<!-- origem 3963 --> - **Planejado**: Cartão fiel, paginação
<!-- origem 3963 --> - **Existe hoje** (evidência da auditoria): TalkXTemplates.tsx:30,206
<!-- origem 3963 --> - **Falta**: Estados/filtros restantes
<!-- origem 3963 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
