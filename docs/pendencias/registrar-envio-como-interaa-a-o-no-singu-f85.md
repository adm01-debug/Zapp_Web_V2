# F85 — Registrar envio como interação no Singu

- **Estado**: NÃO IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.19 Multiplix — plano de finalização (F01–F100)

## Descrição e origem

Registrar envio como interação no Singu.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.19 Multiplix — plano de finalização (F01–F100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: sync_interaction_from_zapp
- **Existe hoje** (evidência da auditoria): 0 ocorrências
- **Falta**: Integração (reverificado 10/12/2026 — confirmado NÃO IMPLEMENTADO: multiplix-send/index.ts não chama sync_interaction_from_zapp/crm-integration. A RPC existe e funciona (fila crm_sync_outbox drenando via PRs #3730/#3732), mas ligar o Multiplix a ela é decisão de negócio: campanha em massa pode gerar milhares de interações no Singu de uma vez, sem desfazer, e não há "resumo"/"assunto" humano definido para esse caso (como existe no fechamento de conversa). Mesma categoria de risco documentada nos itens-irmãos X037/X038 ("decisão de negócio e de autorização, não de engenharia").)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

CRM não sabe que o contato foi acionado

## Dependências

Nenhuma registrada.

## Critério de aceite

- sync_interaction_from_zapp
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).