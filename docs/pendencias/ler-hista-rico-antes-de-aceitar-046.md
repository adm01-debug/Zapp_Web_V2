# 046 — Ler histórico antes de aceitar

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 06 · **Seção**: 3.6 Talk Me (100 + refinamento 50)

## Descrição e origem

Ler histórico antes de aceitar.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.6 Talk Me (100 + refinamento 50)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Ler mensagem completa e mensagens anteriores sem assumir
- **Existe hoje** (evidência da auditoria): "Ler mensagem completa" mostra só a última + contagem (src/features/talk-me/TalkMeView.tsx:613-631); cartões line-clamp-2 (:143, :220)
- **Falta**: ~~Mensagens anteriores com regra de autorização~~ — `TalkMeView.tsx` (botão "Ver histórico (N mensagens pendentes)"/"Ler mensagem completa") + RPC `talk_me_list_pending_messages` (SECURITY DEFINER, revalida perfil/feature flag/fila/papel a cada chamada) já implementados e mergeados em main (itens dependentes do mesmo texto duplicado sob 3 IDs: 037/046/074). 35/35 testes de `TalkMeView.test.tsx` passando.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Atendente decide pegar o atendimento com contexto parcial

## Dependências

regra de RLS para prévia

## Critério de aceite

- Ler mensagem completa e mensagens anteriores sem assumir
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
