# EVO-2 — Pressão de contato

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.20 Multiplix — evoluções da especificação (sem ID no plano)

## Descrição e origem

Pressão de contato.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.20 Multiplix — evoluções da especificação (sem ID no plano)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Alertar contato já acionado
- **Existe hoje** (evidência da auditoria): Nada (§5.2)
- **Falta**: ~~Fonte única de histórico~~ — implementado ponta a ponta depois da auditoria: função `multiplix_pressao_de_contato` em produção (migration 20261206180000), hook useMultiplixPressao.ts chamando a RPC real, aviso data-testid="multiplix-pressao-aviso" em MultiplixView.tsx. Testes: `npx vitest run` — 2 arquivos, 6 testes, 0 falhas.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Cliente acionado em excesso

## Dependências

F85

## Critério de aceite

- Alertar contato já acionado
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
