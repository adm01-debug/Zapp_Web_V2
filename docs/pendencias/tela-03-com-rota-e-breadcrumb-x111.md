# X111 — Tela 03 com rota e breadcrumb

- **Estado**: ENTREGUE (12/12/2026)
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.10 Talk X — Fase 9 · Segmentos (X099–X117: 1 concluído, 18 pendentes)

## Descrição e origem

Tela 03 com rota e breadcrumb.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.10 Talk X — Fase 9 · Segmentos (X099–X117: 1 concluído, 18 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Rota própria + breadcrumb do construtor de segmentos
- **Existe hoje**: rota em `TalkXSegments.tsx:60` (`parseTalkXSegmentsRoute`), `:90,94` (`openBuilder`/`closeBuilder`), `:133,144` (sincronização com a URL) e `:267-281` (leitura/escrita dos parâmetros).
- **Breadcrumb**: `TalkXView.tsx:642` (`ModuleBreadcrumb`) e `:661-663` (`ModuleHeader breadcrumb`); componente em `kit/primitives.tsx:46`.
- **Verificação byte-a-byte**: feita em 12/12/2026 — o construtor deixou de ser inline: tem rota própria e trilha no cabeçalho; nada pendente.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Rota própria
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Histórico

- **12/12/2026** — Fechado ENTREGUE com verificação byte-a-byte no código de `origin/main`.

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: ENTREGUE (12/12/2026)
- **Planejado**: Rota própria + breadcrumb do construtor de segmentos
- **Existe hoje**: rota em `TalkXSegments.tsx:60` (`parseTalkXSegmentsRoute`), `:90,94` (`openBuilder`/`closeBuilder`), `:133,144` (sincronização com a URL) e `:267-281` (leitura/escrita dos parâmetros).
- **Breadcrumb**: `TalkXView.tsx:642` (`ModuleBreadcrumb`) e `:661-663` (`ModuleHeader breadcrumb`); componente em `kit/primitives.tsx:46`.
- **Verificação byte-a-byte**: feita em 12/12/2026 — o construtor deixou de ser inline: tem rota própria e trilha no cabeçalho; nada pendente.
## Histórico
- **12/12/2026** — Fechado ENTREGUE com verificação byte-a-byte no código de `origin/main`.
