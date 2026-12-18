# X054 — Busca ⌘K do módulo
- **Estado**: PARCIAL
- **Em andamento**: PR #3853 + PR #3863 (trata deste item; conferir o estado antes de refazer)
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
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3844 --> - **Falta**: Abrir campanha/segmento/template direto
<!-- origem 3844 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3970 --> - **Em andamento**: PR #3853 + PR #3863 (trata deste item; conferir o estado antes de refazer)
<!-- origem 4080 --> - **Estado**: ENTREGUE (reverificado em 12/12/2026)
<!-- origem 4080 --> - **Verificação byte-a-byte**: feita em 12/12/2026 — `useTalkXCommandItems.ts:25` (`openTalkXItem`) grava o endereço do item antes de trocar de módulo e dispara `popstate` quando o Talk X já está aberto. Campanha: `:98-99` (`replaceTalkXRoute({ campaignId })`, limpando `segment/mode/template/ttab` obsoletos). Segmento: `:119-120` e template: `:137-138` (`replaceTalkXOpenRoute`). O item certo abre direto, sem passar pela Visão geral.
<!-- origem 4080 --> ## Histórico
<!-- origem 4080 --> - 12/12/2026 — busca global abrindo campanha/segmento/template direto conferida (item já estava pronto).
- **Estado**: ENTREGUE
- **Estado**: ENTREGUE (reverificado em 12/12/2026)
- **Falta**: Abrir campanha/segmento/template direto
- **Verificação byte-a-byte**: feita em 12/12/2026 — `useTalkXCommandItems.ts:25` (`openTalkXItem`) grava o endereço do item antes de trocar de módulo e dispara `popstate` quando o Talk X já está aberto. Campanha: `:98-99` (`replaceTalkXRoute({ campaignId })`, limpando `segment/mode/template/ttab` obsoletos). Segmento: `:119-120` e template: `:137-138` (`replaceTalkXOpenRoute`). O item certo abre direto, sem passar pela Visão geral.
## Histórico
- 12/12/2026 — busca global abrindo campanha/segmento/template direto conferida (item já estava pronto).
<!-- origem 3963 --> - **Estado**: PARCIAL
<!-- origem 3963 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3863 --> - **Estado**: ENTREGUE (reverificado em 12/12/2026)
<!-- origem 3863 --> - **Falta**: Abrir campanha/segmento/template direto
<!-- origem 3863 --> - **Verificação byte-a-byte**: feita em 12/12/2026 — `useTalkXCommandItems.ts:25` (`openTalkXItem`) grava o endereço do item antes de trocar de módulo e dispara `popstate` quando o Talk X já está aberto. Campanha: `:98-99` (`replaceTalkXRoute({ campaignId })`, limpando `segment/mode/template/ttab` obsoletos). Segmento: `:119-120` e template: `:137-138` (`replaceTalkXOpenRoute`). O item certo abre direto, sem passar pela Visão geral.
<!-- origem 3863 --> - Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
<!-- origem 3863 --> ## Histórico
<!-- origem 3863 --> - 12/12/2026 — busca global abrindo campanha/segmento/template direto conferida (item já estava pronto).
