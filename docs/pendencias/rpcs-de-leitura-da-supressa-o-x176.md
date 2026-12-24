# X176 — RPCs de leitura da supressão

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.15 Talk X — Fase 14 · Supressão e Analytics (X176–X188: 0 concluídos)

## Descrição e origem

RPCs de leitura da supressão.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.15 Talk X — Fase 14 · Supressão e Analytics (X176–X188: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Lista/KPIs/atividade
- **Existe hoje** (evidência da auditoria): Consulta direta (TalkXSuppression.tsx:142); RPCs = 0
- **Falta**: RPCs
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

X070

## Critério de aceite

- Lista/KPIs/atividade
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## ✅ Entregue (X176/X077 fechados em 05/12/2026)

As três RPCs existem na migration `supabase/migrations/20261009071216_talkx_suppression_read_rpcs.sql`
(`talkx_suppression_list` L.55, `talkx_suppression_stats` L.~250, `talkx_suppression_activity` L.402,
ACL fechada + `is_admin_or_supervisor`) e a tela passou a consumi-las:

- **Lista** — `useTalkXSuppressionList` (`src/hooks/integrations/useTalkXSuppression.ts:247`) chamada em
  `src/components/talkx/TalkXSuppression.tsx:345` com busca/origem/motivo/status/ordem/página no servidor.
  `listRowToEntry` (L.119) monta o contato e o nome da campanha das colunas da RPC; `paged = blacklist`
  porque a página já vem recortada, e o `total` do servidor alimenta `TalkXPagination` (L.686).
  Sem a RPC no banco, a tela mostra erro — a coluna "Nenhum resultado" (`filteredOrSearched`) evita misturar
  "lista vazia" com "filtro sem resultado".
- **KPIs** — `useTalkXSuppressionStats` alimenta os quatro cards e o medidor do Centro de proteção.
- **Trilha** — `fetchTalkXSuppressionActivity` usa `talkx_suppression_activity` para `eventType='all'` e cai
  no caminho antigo (`talkx_campaign_events`) quando a função ainda não existe no banco (erro de função
  inexistente não vira erro de tela) ou quando o filtro é por tipo.

Prova: `npx vitest run src/components/talkx/__tests__/TalkXSuppression src/hooks/integrations/__tests__/useTalkXSuppression`
— **102/102 verdes**, incluindo `TalkXSuppression.listaRpc.test.tsx` (contrato da RPC na primeira renderização e
na busca), `.paginacao.test.tsx` (total 1500 do servidor e offset na página 2), `.atividade.test.tsx` (limite/offset
do rail e do histórico), `.phoneOnly.test.tsx` e `.search.test.tsx`. `tsc --noEmit` sem erros.

Pendente: a migration entra em produção pela PR #3632 (regra 8).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO
