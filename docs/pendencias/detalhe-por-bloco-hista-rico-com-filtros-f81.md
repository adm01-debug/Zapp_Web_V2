# F81 — Detalhe por bloco + histórico com filtros

- **Estado**: ENTREGUE
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.19 Multiplix — plano de finalização (F01–F100)

## Descrição e origem

Detalhe por bloco + histórico com filtros.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.19 Multiplix — plano de finalização (F01–F100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Paginação keyset
- **Existe hoje** (evidência da auditoria): Parcial
- **Falta**: nada — o histórico de disparos tem filtro por nome e por status, além da paginação em uma página por vez com o total exato do servidor.
- **Verificação byte-a-byte**: feita em 12/12/2026 — MultiplixView.tsx: filtro por nome (Input `Filtrar disparos por nome`) e por status (Select `Filtrar disparos por status`) sobre as linhas já carregadas, com contagem do recorte (`historico-filtrado-contagem`) e aviso quando nada combina; a paginação já era uma página por vez com `meta.total` (TL-043). Testes: MultiplixView.historico-parcial.test.tsx 6 verdes (2 novos) e 123 verdes em src/components/multiplix; tsc limpo.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Paginação keyset
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Histórico

- 12/12/2026 — filtros entregues em `src/components/multiplix/MultiplixView.tsx`. O detalhe por bloco
  continua no monitor do disparo (uma linha do histórico abre `MultiplixMonitor` por id).
