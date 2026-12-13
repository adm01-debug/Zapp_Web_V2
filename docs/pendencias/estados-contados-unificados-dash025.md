# DASH-025 — Estados contados unificados

- **Estado**: PARCIAL
- **Em andamento**: PR #3884 (trata deste item; conferir o estado antes de refazer)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Estados contados unificados.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: myActive só ativos
- **Existe hoje** (evidência da auditoria): myActive sem filtro de status (…:88)
- **Falta**: Predicados explícitos — reverificado 10/12/2026: a regressão é real e está viva em produção hoje (`dashboard_contact_counts.myActive` voltou a usar `NOT IN ('resolved','archived')` em vez de `= 'open'`, reintroduzida sem querer pela migration `20261206235500_dash013_dash051_contagens_convivem.sql`, que partiu da versão DASH-024). **Já coberto por PR aberta**: #3774 (`supabase/migrations/20261209040000_dash025_myactive_open_restaurar.sql` + guard `scripts/ci/dashboard-contact-counts-myactive.unit.mjs`), deixada aberta propositalmente — contém DDL de produção, aguarda aprovação do dono.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

"Minhas ativas" conta resolvidas

## Dependências

Nenhuma registrada.

## Critério de aceite

- myActive só ativos
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).