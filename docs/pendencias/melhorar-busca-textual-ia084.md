# IA-084 — Melhorar busca textual

- **Estado**: NÃO IMPLEMENTADO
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