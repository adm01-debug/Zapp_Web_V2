# X078 — Listagem paginada no servidor

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO (05/12/2026)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.8 Talk X — Fase 7 · Visão geral (X077–X082: 0 concluídos)

## Descrição e origem

Listagem paginada no servidor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.8 Talk X — Fase 7 · Visão geral (X077–X082: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Paginação, filtros e realtime no banco
- **Existe hoje** (evidência da auditoria): useTalkXCampaignList.ts (487 l., testado) órfão; tela filtra/pagina em memória (TalkXOverview.tsx:149-171)
- **Falta**: Ligar o hook
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Veredicto (05/12/2026)

O hook `useTalkXCampaignList` deixou de ser órfão: a Visão geral do Talk X passou a
recortar no servidor (filtros → `search`/`status`/`from`/`to`, ordem e página) via
`paginateOnServer`, com paginação por `totalCount` e "refinar" que reconcilia a
lista. O modo em memória continua existindo para o consumidor legado, então nada
regrediu.

Evidência:

- `src/hooks/integrations/useTalkXCampaignList.ts` — `refinar`, `page` controlada,
  `onPageChange`/`onPageSizeChange`, `paginaPedida = paginaControlada ?? requestedPage`
  e retorno com `rows`/`campaigns`.
- `src/components/talkx/TalkXOverview.tsx` — prop `paginateOnServer`, `serverList`
  (~L231), derivados `usarServidor`/`filtered`/`totalDaLista`/`paginaDaLista`/
  `opcoesDePagina` (~L248-254), esqueleto na 1ª carga e bloco de erro com
  `TalkXQueryBoundary` + `retryLista`.
- `src/components/talkx/TalkXView.tsx` — passa `paginateOnServer` ao `<TalkXOverview>`.
- `src/components/talkx/__tests__/TalkXOverview.serverList.test.tsx` (novo, 6 casos) —
  página do servidor, filtros → parâmetros, `sortBy`, paginação por `totalCount`,
  `refinar` e fallback em memória.

O *realtime* citado no critério de aceite segue no canal da tela (não regressão
deste item): a lista do servidor se atualiza pelo mesmo `refetch`.

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Lentidão com muitas campanhas

## Dependências

Nenhuma registrada.

## Critério de aceite

- Paginação, filtros e realtime no banco
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026
Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO (05/12/2026)
<!-- origem 4062 -->   `onPageChange`/`onPageSizeChange`, `paginaPedida = paginaControlada éé requestedPage`
