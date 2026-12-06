# S084 — JourneyStatsHero

- **Estado**: CONCLUÍDO
- **Prioridade**: P2
- **Anexo**: 04 · **Seção**: 3.5 Journey histórico completo (07/10) — S001–S100 + K01–K11

## Descrição e origem

JourneyStatsHero.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.5 Journey histórico completo (07/10) — S001–S100 + K01–K11).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Uma área de estatísticas com tendência
- **Existe hoje** (evidência da auditoria): Componente + 23 testes, não montado
- **Falta**: (fechado em 28/11/2026) Montar na aba — montado na JourneyTab junto com JourneyFilters e JourneyTimeline.
- **Verificação byte-a-byte**: 28/11/2026 — a aba `src/components/inbox/tabs/JourneyTab.tsx` monta o `JourneyStatsHero` real, alimentado por `computeJourneyStats` sobre o `statsInput`/`previousStatsInput` do `useJourneyTimeline`. `tsc` (app + strict) exit 0, `JourneyTab.test.tsx` 8/8, eslint 0 no arquivo.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

J12

## Critério de aceite

- Uma área de estatísticas com tendência
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).