# SL-018 — Espera, transferência, conferência

- **Estado**: NÃO IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 03 · **Seção**: 3.1 Telefonia — plano vivo T01–T100 (+ itens operacionais)

## Descrição e origem

Espera, transferência, conferência.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.1 Telefonia — plano vivo T01–T100 (+ itens operacionais)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Lacuna herdada (fora das 100 etapas)
- **Existe hoje** (evidência da auditoria): calls-access.test.ts:263 it.todo
- **Falta**: Decidir se entra no produto (reverificado 10/12/2026 — confirmado: zero hold/transfer/conferência de chamada SIP em toda a camada de telefonia, só mute/DTMF. `calls-access.test.ts:263` já marca `it.todo`. Decisão do dono: entra no roadmap, e o provedor SIP (Evolution GO) suporta REFER/attended transfer?)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Atendente não consegue transferir ligação

## Dependências

Decisão do dono + provedor

## Critério de aceite

- Lacuna herdada (fora das 100 etapas)
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Falta**: Decidir se entra no produto (reverificado 10/12/2026 — confirmado: zero hold/transfer/conferência de chamada SIP em toda a camada de telefonia, só mute/DTMF. `calls-access.test.ts:263` já marca `it.todo`. Decisão do dono: entra no roadmap, e o provedor SIP (Evolution GO) suporta REFER/attended transferé)  <!-- r4062 -->
