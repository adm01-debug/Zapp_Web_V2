# F59 — Recalcular público agendado

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.19 Multiplix — plano de finalização (F01–F100)

## Descrição e origem

Recalcular público agendado.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.19 Multiplix — plano de finalização (F01–F100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Recalcular elegibilidade no disparo
- **Existe hoje** (evidência da auditoria): Política documentada
- **Falta**: ~~Implementação completa~~ — escopo definido pelo dono em ADR-007 D5 (recalcular ELEGIBILIDADE no disparo, não re-resolver a lista) e já implementado: multiplix-send/index.ts:607 e :935 conferem opt-out no claim e de novo antes do POST (F09). Cron multiplix-send-trigger ativo em produção, últimas execuções com status succeeded. Reverificado também em docs/audits/backlog-reverificado-2026-12-05.md:2000-2001.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Agendado pode enviar para quem saiu

## Dependências

Nenhuma registrada.

## Critério de aceite

- Recalcular elegibilidade no disparo
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
