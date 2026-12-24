# DASH-078 — Capacidade configurada

- **Estado**: ENTREGUE — IMPLEMENTADO (10/12/2026) — reverificado nesta sessão
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Capacidade configurada.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Capacidade operacional real
- **Existe hoje** (evidência da auditoria): Fixo 35 (DemandPrediction.tsx:24, useDemandPrediction.ts:52)
- **Falta**: Nada — reverificado em 10/12/2026 (resistiu a refutacao adversarial): Auditoria de 12/10/2026 citava "Fixo 35" em DemandPrediction.tsx:24 e useDemandPrediction.ts:52 — isso já não existe. Hoje: src/hooks/business/useOnlineCapacity.ts (hook novo) conta atendentes com role agent/supervisor ativos em `profiles` cruzado com presença real-time de…
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Alerta de "capacidade OK" fictício

## Dependências

Nenhuma registrada.

## Critério de aceite

- Capacidade operacional real
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (10/12/2026) — reverificado nesta sessão
