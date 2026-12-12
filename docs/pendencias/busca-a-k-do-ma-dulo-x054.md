# X054 — Busca ⌘K do módulo

- **Estado**: ENTREGUE
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.6 Talk X — Fase 5 · Kit, estados, modais, navegação (X042–X056: 6 concluídos, 9 pendentes)

## Descrição e origem

Busca ⌘K do módulo.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.6 Talk X — Fase 5 · Kit, estados, modais, navegação (X042–X056: 6 concluídos, 9 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Itens que abrem o item certo
- **Existe hoje** (evidência da auditoria): useTalkXCommandItems.ts em CommandPaletteHost
- **Falta**: nada — implementado na PR #2793 (verificado em 12/12/2026).
- **Nota**: `useTalkXCommandItems` (`src/hooks/integrations/useTalkXCommandItems.ts`) abre o item certo: cada ação
  grava o endereço antes de trocar de módulo (`openTalkXItem` → `replaceTalkXRoute({ campaignId })` ou
  `replaceTalkXOpenRoute({ kind, id })` + `replaceTalkXTabRoute`) e limpa os parâmetros do item anterior, para o
  TalkXView montar direto no item. Já dentro do Talk X dispara `popstate` para a tela reler o endereço. Coberto por
  `src/hooks/integrations/__tests__/useTalkXCommandItems.test.ts` (campanha grava `?campaign=`, segmento grava
  `?segment=` + `?tab=segments`).
- **Verificação byte-a-byte**: feita em 12/12/2026 — a rota é gravada ANTES da troca de módulo e os parâmetros concorrentes são removidos (`segment`, `mode`, `template`, `ttab`), que era o defeito real de abrir o módulo em vez do item.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Atalho limitado

## Dependências

X052

## Critério de aceite

- Itens que abrem o item certo
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).