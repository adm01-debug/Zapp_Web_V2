# F84 — Sala de retornos

- **Estado**: CONCLUÍDO
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.19 Multiplix — plano de finalização (F01–F100)

## Descrição e origem

Sala de retornos.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.19 Multiplix — plano de finalização (F01–F100)).

## Estado real conferido

- **Estado atual (12/2026, conferido no código)**: CONCLUÍDO.
- `useMultiplixReplies` tem consumidor: `MultiplixMonitor.tsx:103` (hook) e o bloco
  `role="region" aria-label="Lista de retornos"` (`:154`) lista **só** quem respondeu,
  com atribuição (`REPLY_ATTRIBUTION_TEXT`), data e dois caminhos por linha:
  "Criar tarefa" (EVO-3, `multiplix-retorno-vira-tarefa`) e "Abrir conversa" (`openContactChat`).
- Estados vazio (`:151`), carregando (`:139`) e erro com `retry` (`:144`) decididos pelo
  `status` do hook, não por `replies.length`.
- Testes: `src/components/multiplix/__tests__/MultiplixMonitor.replies.test.tsx` (hook real)
  e `useMultiplixReplies.test.tsx`.
- **O que a auditoria via como faltante**: a tela. Ela chegou na aba "Retornos" do monitor
  do disparo, que é o lugar onde o operador revisa o disparo.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Respostas do disparo não são vistas em um lugar

## Dependências

Nenhuma registrada.

## Critério de aceite

- Respostas filtradas no Chat
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).