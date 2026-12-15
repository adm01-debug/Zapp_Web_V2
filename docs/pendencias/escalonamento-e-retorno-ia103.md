# IA-103 — Escalonamento e retorno

- **Estado**: NÃO IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Escalonamento e retorno.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Motivos, limites, ciclo
- **Existe hoje** (evidência da auditoria): Nada
- **Falta**: Limites/cooldown (reverificado 10/12/2026 — Motivos e Ciclo já existem via outros itens: `chatbot-l1/index.ts:371-385` grava `transfer_reason`; IA-107/IA-108 já implementam escalar→humano→devolver com posse (`conversation_ownership`). O que falta de fato: nenhum teto de quantas vezes uma conversa pode ser escalada nem cooldown anti-ping-pong — grep por `escalation_count`/`max transfer`/cooldown não encontra nada. Definir o número do teto e o tempo de cooldown é decisão de produto, não código.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Conversa urgente sem destino

## Dependências

Nenhuma registrada.

## Critério de aceite

- Motivos, limites, ciclo
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).