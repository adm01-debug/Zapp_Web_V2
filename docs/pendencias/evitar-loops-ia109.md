# IA-109 — Evitar loops

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Evitar loops.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Filtrar ecos/duplicatas
- **Existe hoje** (evidência da auditoria): Rate limit por IP (chatbot-l1/index.ts:39)
- **Falta**: ~~Dedupe de entrada~~ — já existia ANTES da auditoria, só não foi visto porque mora em `evolution-webhook-messages.ts` (camada acima do `chatbot-l1`): índice único `ux_messages_dedup`, função `ingest_inbound_message`, outcome `duplicate` nunca dispara o chatbot L1 nem webhook duplicado nem eco da própria mensagem do bot (`!key.fromMe` checado). Teste de contrato confirma ("F3-2: idempotência... NÃO dispara downstream").
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Ciclos de resposta automática

## Dependências

Nenhuma registrada.

## Critério de aceite

- Filtrar ecos/duplicatas
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
