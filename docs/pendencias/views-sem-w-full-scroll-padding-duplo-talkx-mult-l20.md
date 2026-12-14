# L20 — Views sem w-full, scroll/padding duplo (TalkX/Multiplix), header sticky, guard de outline, fechamento visual

- **Estado**: ENTREGUE (14/12/2026)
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

## Conferencia de 14/12/2026

Escopo do card conferido item a item em 14/12/2026 (as 7 fatias L6–L30 sao o mesmo item):

- **`w-full` e `min-w-0` nas raizes**: `src/components/multiplix/MultiplixView.tsx:680,687` e
  `src/components/talkx/TalkXOverview.tsx:447-460` usam `min-w-0`; o `ViewContainer`
  (`src/components/layout/ViewContainer.tsx:43-52`) mantem `w-full min-w-0` como dono unico do scroll.
- **Padding/scroll duplo**: `ViewContainer` ganhou `ownScroll` (nao rola nem aplica gutter quando a view
  tem o proprio scroller) e `compactGutter`; `src/pages/ViewRouter.tsx:173-176` liga as duas listas,
  com `talkx` em `COMPACT_GUTTER_VIEWS`. Nenhuma raiz TalkX/Multiplix tem padding proprio.
- **Header/rodape sticky**: `src/components/talkx/TalkXCampaignWizard.tsx:241` (barra de acao),
  `src/components/multiplix/MultiplixView.tsx:990` (cabecalho de tabela) e `:1243` (barra de acao).
- **Guard de outline (o item que faltava)**: criado `scripts/ci/a11y-focus-outline-ratchet.mjs` com
  baseline `scripts/ci/a11y-focus-outline-baseline.json` (0 violacoes) e teste
  `a11y-focus-outline-ratchet.unit.mjs` (9 casos), que entra no CI pela descoberta automatica de
  `scripts/ci/*.unit.mjs` em `.github/workflows/ci.yml:169`. Tres elementos interativos estavam sem
  foco visivel e foram corrigidos: `ChatInputArea.tsx` (textarea e borda do composer) e
  `TalkXTemplateEditor.tsx` (campo de peso e textarea da variante). O guard deixou `src/vendor/**`
  fora do escopo de proposito: `QuickAdd.tsx` (campo de captura) e `ContactCombobox.tsx` (botao do
  contato) tambem estao sem foco visivel, mas sao copia congelada de `promo-tarefas` e a trava
  `scripts/ci/promo-tarefas-vendor.unit.mjs` (RB-007/DD-88) proibe edicao local, entao a correcao
  desses dois tem de subir pelo repositorio de origem do vendor.

Nenhuma view perdeu funcionalidade; nenhum elemento mudou de comportamento fora do foco.
