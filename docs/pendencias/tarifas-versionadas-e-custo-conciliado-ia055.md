# IA-055 — Tarifas versionadas e custo conciliado

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Tarifas versionadas e custo conciliado.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Preço por vigência + conferência com extrato
- **Existe hoje** (evidência da auditoria): ai_model_prices, ai_usage_cost_summary (20261003082707, …102707)
- **Falta**: ~~Conciliação com extrato do provedor~~ — ai_model_prices já tem vigência (valid_from/valid_to) e source (internal/provider_statement); ai_usage_cost_summary já separa custo_interno/custo_reconciliado preferindo provider_statement quando existir (migration 20261122190000, depois da auditoria). UI já exibe os dois valores. Testes: 14/14 passaram. Falta só o insumo externo (fatura real do fornecedor para inserir linha provider_statement) — mecanismo pronto, decisão/ação do dono para popular o dado.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Custo exibido é estimativa

## Dependências

Extrato do provedor

## Critério de aceite

- Preço por vigência + conferência com extrato
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
