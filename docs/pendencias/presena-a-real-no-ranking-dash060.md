# DASH-060 — Presença real no ranking

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3499
  - `useLeaderboard` ignora `is_online` da RPC (é `p.is_active`, conta ativa) e deriva `isOnline` da presença real (`useAgentPresenceMap`, agent_presence) cruzada com `get_team_profiles` (profile_id → user_id), fora do fetch: mudar presença não refaz a RPC.
  - `away`, perfil sem par ou presença ausente = offline (falha segura). Ranking, KPI "Agentes online" e bolinha verde passam a mostrar o número real (vai cair).
  - Fora: a RPC `dashboard_leaderboard` continua chamando conta ativa de `is_online` (corrigir pede migration, com o dono).
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Presença real no ranking.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Online = presença
- **Existe hoje** (evidência da auditoria): p.is_active AS is_online (20261003272707_reconcile_local_replay_with_canonical.sql:537)
- **Falta**: Usar presença
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Agente desconectado aparece online

## Dependências

Nenhuma registrada.

## Critério de aceite

- Online = presença
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3499) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3499
