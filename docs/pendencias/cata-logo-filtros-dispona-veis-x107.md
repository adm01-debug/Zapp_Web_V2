# X107 — Catálogo "Filtros disponíveis"

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3510
  - Catálogo "Filtros" do construtor de segmentos ganhou busca por nome (sem acento/caixa); categorias sem resultado somem e há o vazio "Nenhum filtro encontrado". Clique e arrastar seguem iguais.
  - O catálogo deixou de ser `hidden xl:block`: aparece em qualquer largura, abaixo dos grupos. Ctrl+Z dentro da busca não desfaz mais uma condição.
  - Fora: arrastar no toque (HTML5 DnD não funciona em celular; o clique funciona).
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.10 Talk X — Fase 9 · Segmentos (X099–X117: 1 concluído, 18 pendentes)

## Descrição e origem

Catálogo "Filtros disponíveis".

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.10 Talk X — Fase 9 · Segmentos (X099–X117: 1 concluído, 18 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Categorias, busca, arrastar
- **Existe hoje** (evidência da auditoria): Catálogo básico
- **Falta**: Completo
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

X100

## Critério de aceite

- Categorias, busca, arrastar
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3510) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3510
