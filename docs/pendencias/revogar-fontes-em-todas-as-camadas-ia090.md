# IA-090 — Revogar fontes em todas as camadas

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3502
  - `useKnowledgeBase.deleteFile`: arquivo com `article_id` exclui o ARTIGO gerado (o ON DELETE CASCADE existente leva a linha do arquivo); recusa (erro/0 linhas) não remove o objeto do Storage. Sem artigo, mantém o DELETE só do arquivo. O diálogo de exclusão avisa que o artigo sai da base e da IA.
  - Excluir/editar/despublicar artigo ou excluir arquivo invalida o cache `['knowledge-base-search']`.
  - Fora: corrida já existente — arquivo excluído enquanto o `ai-kb-ingest` processa (ainda sem `article_id`) pode deixar artigo órfão.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Revogar fontes em todas as camadas.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Exclusão propagada a caches/memória
- **Existe hoje** (evidência da auditoria): is_published filtra fallback
- **Falta**: Propagação
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Conteúdo revogado reaparece

## Dependências

Nenhuma registrada.

## Critério de aceite

- Exclusão propagada a caches/memória
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3502) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3502
