# DIST-6 — Painel de monitoramento da distribuição e alertas de fallback

- **Estado**: NÃO IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 05 · **Seção**: 3.4 Filas, SLA, War Room e Distribuição

## Descrição e origem

Painel de monitoramento da distribuição e alertas de fallback.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.4 Filas, SLA, War Room e Distribuição).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Dashboard + alertas (% fila manual, % round-robin)
- **Existe hoje** (evidência da auditoria): nada
- **Falta**: Tudo (reverificado 10/12/2026 — confirmado NÃO IMPLEMENTADO: nenhum log/coluna grava qual algoritmo de atribuição (manual vs round-robin) venceu por conversa; `queues.distribution` só tem round_robin/least_busy/skill, sem 'manual'. Decisão do dono: (1) definir métrica de "fila manual" sem dado de log hoje (proxy vs. nova coluna/tabela — DDL de produção) e (2) escolher o(s) limiar(es) que disparam alerta.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Sem visibilidade da distribuição

## Dependências

DIST-1

## Critério de aceite

- Dashboard + alertas (% fila manual, % round-robin)
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).