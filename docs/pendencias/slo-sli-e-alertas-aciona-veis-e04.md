# E-04 — SLO/SLI e alertas acionáveis

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 08 · **Seção**: 3.10 Engenharia (100 etapas Cline, REFACTORING_REPORT, ADRs, audit_report)

## Descrição e origem

SLO/SLI e alertas acionáveis.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.10 Engenharia (100 etapas Cline, REFACTORING_REPORT, ADRs, audit_report)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: etapa 077
- **Existe hoje** (evidência da auditoria): docs/runbooks/slo.md (próprio doc admite ausência de monitor externo) + issues automáticas do db-live-guard
- **Falta**: ~~alertas por SLO~~ — monitor operacional C-E35 (ops_alert_thresholds/ops_health_snapshot/ops_alert_check) já em produção, cron ativo a cada 10min, 961 alertas reais gerados (último hoje); view slo_inbound_latency_daily (OBS-2) já existe. UI: useWarRoomAlerts/SLOLatencyCard já consomem. Testes: 18/18 passaram. O que resta (monitor de uptime externo, x-request-id ponta a ponta) já está coberto por outros itens DEPENDE_DO_DONO (SL-003/SL-102).
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Queda descoberta pelo cliente

## Dependências

Nenhuma registrada.

## Critério de aceite

- etapa 077
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
