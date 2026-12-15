# CT-019 — Ordenação por último pedido/tempo sem comprar/RFM

- **Estado**: PARCIAL
- **Prioridade**: P2
- **Anexo**: 04 · **Seção**: 3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)

## Descrição e origem

Ordenação por último pedido/tempo sem comprar/RFM.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Rótulos completos + critérios comerciais
- **Existe hoje** (evidência da auditoria): ContactToolbar.tsx:18-23 (5 sorts de nome/data)
- **Falta**: Sorts comerciais (reverificado 10/12/2026 — confirmado real: só 5 sorts genéricos existem, dado comercial (RFM/último pedido) só vem do Singu, por lookup pontual, nunca persistido na tabela `contacts`. Encadeado em CT-023/CT-024 → CT-111 (pedido ao Singu). Depende do dono enviar o pedido formal ao Singu antes de qualquer sort comercial ser possível no banco.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

CT-023

## Critério de aceite

- Rótulos completos + critérios comerciais
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).