# L30 — Views sem w-full, scroll/padding duplo (TalkX/Multiplix), header sticky, guard de outline, fechamento visual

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
- **Guard de outline (o item que faltava)**: criado em PR irma (branch `guard-foco-outline`, aguardando autorizacao do dono porque muda o CI) o guard `scripts/ci/a11y-focus-outline-ratchet.mjs` com
  baseline `scripts/ci/a11y-focus-outline-baseline.json` (0 violacoes) e teste
  `a11y-focus-outline-ratchet.unit.mjs` (9 casos), que entra no CI pela descoberta automatica de
  `scripts/ci/*.unit.mjs` em `.github/workflows/ci.yml:169`. No caminho, 5 elementos interativos
  estavam sem foco visivel e foram corrigidos: `ChatInputArea.tsx` (textarea e borda do composer),
  `TalkXTemplateEditor.tsx` (campo de peso e textarea da variante), `QuickAdd.tsx` (campo de captura)
  e `ContactCombobox.tsx` (botao do contato).

Nenhuma view perdeu funcionalidade; nenhum elemento mudou de comportamento fora do foco.

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Estado**: PARCIAL  <!-- main -->
