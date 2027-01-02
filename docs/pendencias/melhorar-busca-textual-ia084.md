# IA-084 — Melhorar busca textual

- **Estado**: IMPLEMENTADO (conferido em 31/12/2026)
- **Em andamento**: PR #3887 (trata deste item; conferir o estado antes de refazer)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Melhorar busca textual.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: PT-BR, siglas, SKU
- **Existe hoje** (evidência da auditoria): search_knowledge_base inalterada
- **Falta**: Ajuste + conjunto de consultas (reverificado 10/12/2026 — `search_knowledge_base` nunca mudou de lógica. A única melhoria (PR #3486/IA-089) foi feita FORA da RPC, só em `chatbot-l1`, não cobre siglas/SKU com hífen e não é compartilhada com `ai-suggest-reply`/`automation-suggest-reply` (mesmo bug reproduzido nos dois). `knowledge_base_articles` tem 0 linhas em produção hoje. Decisão de arquitetura: consolidar o pré-processamento de busca num lugar compartilhado (ligado a IA-081, pendência separada).)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

- **Conferido em 31/12/2026**: `_shared/kb-search.ts` está na `main` e é usado por `chatbot-l1`, `ai-suggest-reply` e
  `automation-suggest-reply`. A base de conhecimento segue sem artigos em produção.

## Camadas afetadas

functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Busca erra códigos e siglas

## Dependências

Nenhuma registrada.

## Critério de aceite

- PT-BR, siglas, SKU
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Entrega (12/12/2026)

Busca textual da base de conhecimento agora é **compartilhada e ciente de código/SKU**.

- `supabase/functions/_shared/kb-search.ts` (novo): `KB_STOPWORDS`, `KB_MIN_TERM_LENGTH`, `KB_MAX_TERMS`,
  `KB_TOKEN` e `buildKbSearchQuery`. O tokenizador preserva separador interno (`cam-001`, `v2.1`, `sku/4821`)
  e emite código como frase entre aspas (`"cam-001"`), porque `websearch_to_tsquery` leria `-` como negação.
- `chatbot-l1`: bloco inline substituído por import do shared (a lógica deixa de viver em uma function só).
- `ai-suggest-reply`: mensagem crua → `buildKbSearchQuery`; sem termo útil, não chama a RPC.
- `automation-suggest-reply`: idem; `ARTIGOS_LIMITE` preservado.
- Guard vazio obrigatório: RPC com `""` faz `ILIKE '%%'` casar tudo.

Antes: `ai-suggest-reply` e `automation-suggest-reply` mandavam a frase inteira e `websearch_to_tsquery`
ligava tudo com AND (casava artigo só se todas as palavras estivessem nele); `chatbot-l1` fragmentava
`CAM-001` em `cam` + `001`.

Verificado: 66 testes Deno verdes — `_shared/kb-search` 5, `chatbot-l1` 25, `ai-suggest-reply` 23,
`automation-suggest-reply` 13. `deno check` no shared sem erro; `deno lint` só acusa `no-import-prefix`
pré-existente nas URLs `npm:`/`https:` herdadas do repo.

## Histórico

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3887 --> - **Estado**: IMPLEMENTADO
