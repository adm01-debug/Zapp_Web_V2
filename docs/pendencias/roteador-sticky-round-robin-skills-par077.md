# PAR-077 — Roteador sticky + round-robin + skills

- **Estado**: IMPLEMENTADO (01/12/2026) — PR #3522
  - O diálogo Editar fila (card da fila e botão Configurar) agora grava distribuição, "manter o último atendente" (sticky), limite de conversas por atendente, fila de transbordo (sem a própria fila) e pausa, com estados de carregando/erro da lista de filas.
  - Só os campos de roteamento alterados vão no update (fila carregada sem eles não é sobrescrita); ciclo de transbordo (erro 23514 do trigger) vira o aviso "Transbordo em ciclo".
  - Fora: badge de distribuição/pausa no card da fila e cadastro de requisitos de habilidade por fila (sem eles, "Por habilidade" funciona como menos ocupado, e a tela diz isso). Sem ensaio real em produção.
- **Prioridade**: P2
- **Anexo**: 05 · **Seção**: 3.4 Filas, SLA, War Room e Distribuição

## Descrição e origem

Roteador sticky + round-robin + skills.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.4 Filas, SLA, War Room e Distribuição).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: ticket-router, sticky_assignments, queue_routing_rules
- **Existe hoje** (evidência da auditoria): Só skill_based_assign manual (src/components/settings/SkillBasedRoutingSettings.tsx:129)
- **Falta**: Roteador automático
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Igual a DIST-1

## Dependências

Nenhuma registrada.

## Critério de aceite

- ticket-router, sticky_assignments, queue_routing_rules
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).