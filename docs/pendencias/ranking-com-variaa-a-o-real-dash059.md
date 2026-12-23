# DASH-059 — Ranking com variação real

- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Ranking com variação real.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Sem rank anterior fictício
- **Existe hoje** (evidência da auditoria): previousRank: row.rank (src/hooks/gamification/useLeaderboard.ts:98)
- **Falta**: ~~Snapshot anterior~~ ? entregue (ver "Entrega")
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Seta de "subiu/caiu" nunca é real

## Dependências

Nenhuma registrada.

## Critério de aceite

- Sem rank anterior fictício
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Entrega

Duas etapas, as duas provadas por teste:

**1. Snapshot anterior (o defeito do card).** O card dizia `previousRank: row.rank`
(`useLeaderboard.ts:98`), ou seja, o rank anterior era o proprio rank recem-calculado:
a seta de "subiu/caiu" e a celebracao de 1o lugar nunca disparavam. Hoje o hook guarda
o rank da ultima leitura bem-sucedida em `previousRanksRef` e monta
`previousRank: previousRanks[row.profile_id] ?? row.rank` ? variavel REAL, e o fallback
no rank atual para quem nao tem leitura anterior (nada de variacao inventada na 1a carga).
Provado em `useLeaderboard.test.tsx` ("rank anterior real", 09/12/2026): Bruno sobe de 2o
para 1o e `previousRank` continua 2.

**2. Lacuna que sobrou: a memoria era global.** `previousRanksRef` era um unico mapa
`profile_id -> rank`, mas a RPC `dashboard_leaderboard` **recalcula o rank dentro do
recorte** (hoje/semana/mes). Trocar o seletor comparava a posicao do mes com a da semana ?
variacao ficticia de novo, so que disfarcada. Corrigido: a memoria passou a ser
`periodo -> profile_id -> rank`.

Provado por `useLeaderboard.test.tsx` ("variacao por periodo (DASH-059)"):
sem a correcao o 1o caso falha com `previousRank` 2 para o rank 1 do mes (comparacao entre
recortes); com ela, `previousRank` cai no proprio rank na 1a leitura do mes e a memoria da
semana fica intacta para quando o usuario voltar. O 2o caso garante que a correcao **nao
neutralizou** a variacao dentro do mesmo periodo.

`npx vitest run src/hooks/gamification/__tests__/useLeaderboard.test.tsx` ? 28/28.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: PARCIAL
<!-- origem 3942 --> - **Falta**: Snapshot anterior
<!-- origem 3970 --> - **Em andamento**: PR #3943 (trata deste item; conferir o estado antes de refazer)
