Especialista: iris (area-front-componentes)

# N-125 — retomada: KPIs da Visão geral com fonte da RPC, barras e comparativos

## O que mudou e por quê (retomada de conflito)
- Esta é a retomada da entrega aprovada `e608a55df` (`v2/n125-talkx-kpis-visao-geral-2610101920826f`).
- Conferi o código ATUAL. A parte grande do N-125 **já entrou** na `dia`: o hook `src/hooks/integrations/useTalkXOverviewStats.ts` (RPC `talkx_overview_stats(p_from,p_to)`, 30 s só com campanha ativa, `previous` nulo em "Todo o período"), o `invalidateQueries([TALKX_OVERVIEW_STATS_KEY])` no `useTalkX.ts` e os testes do hook/filtros/estados são idênticos na base (HEAD × e608a55df = 0 linhas nesses arquivos). Não recommitei isso.
- O que **faltava** mesmo na `dia` era o comparativo no card "Total de campanhas", as barras no card certo e o teste do componente:
  - `src/components/talkx/TalkXOverview.tsx` (8 linhas): "Total de campanhas" ganha `comparison={{ previous: prev?.campaignsSent, kind: 'relative' }}`; as barras de envios por dia (`dailySent`) passam de "Em andamento" (estado atual, sem série) para "Contatos alcançados" (envios do período); "Taxa de sucesso" passa a `value={rate} suffix="%"` (mantém o "%" colado no número via `KpiCard`).
  - `src/components/talkx/__tests__/TalkXOverview.comparativo.test.tsx` (novo, 164 linhas): teste do COMPONENTE real com o HOOK real; só o `supabase.rpc` é falso.
- Conflito resolvido preservando a ponta da `dia`: quando a base já tinha a mesma mudança (hook/invalidate/testes), fiquei com a base; apliquei do `e608a55df` só o delta que faltava.

## Prova
- vermelho antes (teste novo contra a base, SEM a correção):
  `npx vitest run src/components/talkx/__tests__/TalkXOverview.comparativo.test.tsx`
  → `TypeError: Cannot read properties of null (reading 'textContent')` em `comparativo('Total de campanhas')!.textContent` (linha 129) — o card "Total de campanhas" não tinha variação.
- verde depois:
  `npx vitest run .../TalkXOverview.comparativo.test.tsx .../TalkXOverview.filters.test.tsx .../TalkXOverview.states.test.tsx .../useTalkXOverviewStats.test.tsx`
  → `Test Files  4 passed (4); Tests  25 passed (25)`
- verificação do cartão: `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO (185s)`; `db_guard OK`, `tipos OK`, `lint OK`, `migrations OK`. (banco local não verificado por falta do nome do conjunto — o cartão não pede banco.)

## Critério de pronto
1. Teste do componente: `TalkXOverview` usa o hook novo (`useTalkXOverviewStats`, arquivo:linha em `TalkXOverview.tsx:176`); "Todo o período" esconde comparativos (caso 2 do teste: a RPC traz `previous`, mas `resolveOverviewWindow('all', null)` devolve `comparable:false` → `previous:null` → nenhuma variação); só tokens de cor (o teste lê `text-success` no DOM do card; nenhuma cor crua no meu diff); `motion-safe`/reduzir movimento: as animações do `KpiCard` seguem `useReducedMotion` (não toquei animação).
2. Vermelho→verde citado acima, com a linha do erro e a linha de resumo.
3. Nada fora do título: `git diff --stat` = `TalkXOverview.tsx | 8 +-` e o teste novo; 8.942 caracteres de diff (abaixo dos 25 mil).

## O que NÃO fiz e por quê
- Não recommitei o hook, o `useTalkX.ts` nem os testes do hook/filtros/estados: já estão na `dia` (mesmo conteúdo); commitá-los de novo seria `(b) commit quando a correção já existe`.
- Nenhuma dependência nova, nenhum DDL/Edge, nenhuma migration.
