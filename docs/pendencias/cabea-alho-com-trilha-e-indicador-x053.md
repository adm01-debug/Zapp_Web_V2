# X053 — Cabeçalho com trilha e indicador

- **Estado**: ENTREGUE (reverificado em 12/12/2026)
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.6 Talk X — Fase 5 · Kit, estados, modais, navegação (X042–X056: 6 concluídos, 9 pendentes)

## Descrição e origem

Cabeçalho com trilha e indicador.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.6 Talk X — Fase 5 · Kit, estados, modais, navegação (X042–X056: 6 concluídos, 9 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Breadcrumb + indicador
- **Existe hoje** (evidência da auditoria): "Ao vivo" e "Ajuda" (TalkXView.tsx:320-331); sem breadcrumb
- **Falta**: Breadcrumb
- **Verificação byte-a-byte**: feita em 12/12/2026 — trilha no cabeçalho: `TalkXView.tsx:642` (`ModuleBreadcrumb` com o nome da campanha no Monitor e clique em "Campanhas" voltando à lista) e `:661-663` (`ModuleHeader breadcrumb={moduleTrail(...)}`, que monta a trilha por aba/sub-visão). O indicador "Ao vivo" continua em `ActiveCampaignIndicator` no `right` do mesmo cabeçalho. Componente: `kit/primitives.tsx:46` (`ModuleBreadcrumb`, `nav aria-label="Trilha de navegação"`).

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Navegação menos clara

## Dependências

X052

## Critério de aceite

- Breadcrumb + indicador
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Histórico

- 12/12/2026 — trilha de navegação no cabeçalho conferida (item já estava pronto).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Estado**: PARCIAL  <!-- main -->
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).  <!-- main -->

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: PARCIAL
<!-- origem 3942 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3970 --> - **Em andamento**: PR #3863 (trata deste item; conferir o estado antes de refazer)
