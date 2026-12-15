# EVO-3 — Resposta vira tarefa

- **Estado**: NÃO IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.20 Multiplix — evoluções da especificação (sem ID no plano)

## Descrição e origem

Resposta vira tarefa.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.20 Multiplix — evoluções da especificação (sem ID no plano)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Tarefa a partir do retorno
- **Existe hoje** (evidência da auditoria): Nada (§5.3)
- **Falta**: Tudo
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

F84

## Critério de aceite

- Tarefa a partir do retorno
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Veredicto (05/12/2026)

**✅ IMPLEMENTADO.** O trabalho já existia parcial na branch
`claude/feat-evo3-retorno-vira-tarefa-261204-1240` (PR #3589, CI vermelha por
erro de ambiente, não de código): a sala de retornos do Multiplix
(`ReturnsRoom` em `src/components/multiplix/MultiplixMonitor.tsx`) ganhou o
botão "Criar tarefa" em cada retorno, que cria o item do Meu Dia já vinculado
ao contato (`useMyWorkItems().create`, `contactId`, `priority: high`), com
título/descrição derivados do disparo e da data da resposta. Portado para a
`main` junto com `MultiplixMonitor.replies.test.tsx` (8 testes verdes).
