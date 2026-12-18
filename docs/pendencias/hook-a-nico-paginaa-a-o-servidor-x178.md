# X178 — Hook único + paginação servidor

- **Estado**: ENTREGUE em 13/12/2026
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.15 Talk X — Fase 14 · Supressão e Analytics (X176–X188: 0 concluídos)

## Descrição e origem

Hook único + paginação servidor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.15 Talk X — Fase 14 · Supressão e Analytics (X176–X188: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Um ponto de acesso
- **Existe hoje** (evidência da auditoria): useTalkXSuppression() morto (useTalkXSuppression.ts:38-110)
- **Falta**: Unificar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Implementação — 13/12/2026

- **Gap da auditoria (12/10)**: "`useTalkXSuppression()` morto (useTalkXSuppression.ts:38-110)" e listas sem paginação de servidor.
- **Hoje**: o hook monolítico foi desmembrado em hooks usados — `useTalkXSuppressionList` (`src/hooks/integrations/useTalkXSuppression.ts:248`), `useTalkXSuppressionActivity` e `useTalkXSuppressionStats`, todos consumidos em `src/components/talkx/TalkXSuppression.tsx:352-454`. A lista pagina no servidor por `limite`/`offset` (`:223`, `:238-239`, `:285-286` — `p_limite`/`p_offset` na RPC) e a tela desenha o paginador (`TalkXSuppression.tsx:768`).

## Camadas afetadas

RLS/permissões, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

X176

## Critério de aceite

- Um ponto de acesso
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3963 --> - **Estado**: PARCIAL
