# DASH-051 — Elegibilidade única de SLA

- **Estado**: IMPLEMENTADO (15/12/2026) — conferido no código (ver Observação)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Observação (reconferência 15/12/2026)

O texto de *Estado real conferido* acima registra um "Falta" riscado (~~...~~) porque o que restava já foi entregue. A varredura conferiu a evidência citada no próprio card no repositório atual e ela existe; por isso o estado passa de PARCIAL para IMPLEMENTADO. Estado anterior: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)

## Descrição e origem

Elegibilidade única de SLA.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Mesmo denominador em painel/fila/ranking
- **Existe hoje** (evidência da auditoria): Tally único no hook; RPC com DISTINCT ON
- **Falta**: ~~Unificar com RPC~~ — migrations `20261204180000_dash051_sla_rate_elegibilidade.sql` e `20261206235500_dash013_dash051_contagens_convivem.sql` (PR #3713) já unificaram painel (`slaFirstResponse.ts`), fila (`dashboard_contact_counts.per_queue.slaRate`) e ranking (`sla_first_response_metrics.byAgent`) na mesma regra (`first_response_at IS NOT NULL OR first_response_breached IS TRUE`). Confirmado ao vivo no banco oficial, migrations aplicadas em produção.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Mesmo denominador em painel/fila/ranking
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
<!-- origem 3977 --> - **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
<!-- origem 3977 --> ## Conferencia de 13/12/2026
<!-- origem 3977 --> Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
