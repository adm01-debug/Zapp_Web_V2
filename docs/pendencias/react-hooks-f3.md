# F3 — react-hooks/

- **Estado**: PARCIAL
- **Prioridade**: P2
- **Anexo**: 07 · **Seção**: 3.3 Dívida de lint (6 fatias)

## Descrição e origem

react-hooks/.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.3 Dívida de lint (6 fatias)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: 179 (na verdade 233)
- **Existe hoje** (evidência da auditoria): set-state-in-effect 87, refs 87, exhaustive-deps 22, purity 8, preserve-memo 5, outros 3
- **Falta**: refatorar por diretório (reverificado 10/12/2026 — contagem real na baseline de lint hoje (09/12/2026): 115 ocorrências em 80 arquivos (antes 212 na auditoria de 12/10 — já cai organicamente via outras PRs, mas não zerado). Não é diff de 1-3 arquivos: corrigir set-state-in-effect/exhaustive-deps/refs pode mudar comportamento de render/efeito em 80 arquivos de 10+ módulos distintos, indo contra a regra de "diff mínimo"/"uma tarefa por vez" se feito de uma vez. Precisa de decisão do dono sobre dividir em lotes por diretório/prioridade.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Bugs sutis de estado/render

## Dependências

Nenhuma registrada.

## Critério de aceite

- 179 (na verdade 233)
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).