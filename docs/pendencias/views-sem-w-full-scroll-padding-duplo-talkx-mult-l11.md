# L11 — Views sem w-full, scroll/padding duplo (TalkX/Multiplix), header sticky, guard de outline, fechamento visual

- **Estado**: ENTREGUE (22/12/2026)
- **Prioridade**: P3
- **Anexo**: 06 · **Seção**: 3.9 Correção de layout (30) e tipografia (100)

## Descrição e origem

Views sem w-full, scroll/padding duplo (TalkX/Multiplix), header sticky, guard de outline, fechamento visual.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.9 Correção de layout (30) e tipografia (100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: conforme plano
- **Existe hoje** (evidência da auditoria): ViewContainer existe; padding duplo e fechamento visual pendentes
- **Falta**: Medir/ajustar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Baixo

## Dependências

Nenhuma registrada.

## Critério de aceite

- conforme plano
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 22/12/2026

Escopo do card conferido item a item sobre a main (as 7 fatias L6–L30 sao o mesmo item):

- **`w-full` e `min-w-0` nas raizes**: `src/components/multiplix/MultiplixView.tsx:807,814` e
  `src/components/talkx/TalkXOverview.tsx:447-460` usam `min-w-0`; o `ViewContainer`
  (`src/components/layout/ViewContainer.tsx:35,51`) mantem `w-full min-w-0` como dono unico do scroll.
- **Padding/scroll duplo**: `ViewContainer` tem `ownScroll` (nao rola nem aplica gutter quando a view
  tem o proprio scroller) e `compactGutter`; `src/pages/ViewRouter.tsx:32-35,174-175` liga as duas listas,
  com `talkx` em `COMPACT_GUTTER_VIEWS`. Nenhuma raiz TalkX/Multiplix tem padding proprio.
- **Header/rodape sticky**: `src/components/talkx/TalkXCampaignWizard.tsx:241` (barra de acao),
  `src/components/multiplix/MultiplixView.tsx:1117` (cabecalho de tabela) e `:1370` (barra de acao).
- **Guard de outline**: `scripts/ci/a11y-focus-outline-ratchet.mjs` acusa elemento interativo nativo
  (`input`, `textarea`, `select`, `button`, `a[href]`) que apaga o outline sem ring de foco visivel
  (`focus-visible:ring-<n>`, n >= 1) ou outline proprio; entra no CI pelo `node --test scripts/ci/*.unit.mjs`
  de `.github/workflows/ci.yml`, com teste `scripts/ci/a11y-focus-outline-ratchet.unit.mjs` (10 casos) e
  baseline `scripts/ci/a11y-focus-outline-baseline.json` (3 excecoes com motivo: `TalkXMessageEditor.tsx`,
  `TalkXHelpCenter.tsx` e `command-palette.tsx`). Excecao stale — arquivo que deixou de violar — derruba o
  check para o baseline so encolher.
- **Foco visivel nos 5 elementos que faltavam** (conferido no codigo da main): `ChatInputArea.tsx`
  (textarea e borda do composer), `TalkXTemplateEditor.tsx` (campo de peso e textarea da variante),
  `QuickAdd.tsx` (campo de captura) e `ContactCombobox.tsx` (botao do contato) trocam o
  `focus-visible:outline-none` por `focus-visible:ring-1`.

Nenhuma view perdeu funcionalidade; nenhum elemento mudou de comportamento fora do foco.
