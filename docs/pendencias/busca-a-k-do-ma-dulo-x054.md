# X054 — Busca ⌘K do módulo

- **Estado**: ENTREGUE (reverificado em 12/12/2026)
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.6 Talk X — Fase 5 · Kit, estados, modais, navegação (X042–X056: 6 concluídos, 9 pendentes)

## Descrição e origem

Busca ⌘K do módulo.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.6 Talk X — Fase 5 · Kit, estados, modais, navegação (X042–X056: 6 concluídos, 9 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Itens que abrem o item certo
- **Existe hoje** (evidência da auditoria): useTalkXCommandItems.ts em CommandPaletteHost
- **Falta**: Abrir campanha/segmento/template direto
- **Verificação byte-a-byte**: feita em 12/12/2026 — `useTalkXCommandItems.ts:25` (`openTalkXItem`) grava o endereço do item antes de trocar de módulo e dispara `popstate` quando o Talk X já está aberto. Campanha: `:98-99` (`replaceTalkXRoute({ campaignId })`, limpando `segment/mode/template/ttab` obsoletos). Segmento: `:119-120` e template: `:137-138` (`replaceTalkXOpenRoute`). O item certo abre direto, sem passar pela Visão geral.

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

## Histórico

- 12/12/2026 — busca global abrindo campanha/segmento/template direto conferida (item já estava pronto).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Estado**: PARCIAL  <!-- main -->
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).  <!-- main -->

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: PARCIAL
<!-- origem 3942 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3970 --> - **Em andamento**: PR #3853 + PR #3863 (trata deste item; conferir o estado antes de refazer)
