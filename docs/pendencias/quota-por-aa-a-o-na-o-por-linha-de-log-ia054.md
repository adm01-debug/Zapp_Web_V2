# IA-054 — Quota por ação (não por linha de log)

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3491
  - A cota diária de `enforceAiGuards` (`_shared/ai-guards.ts`) conta ações com contagem EXATA no servidor (HEAD + `count=exact`, sem baixar linhas — não depende de `max_rows`), só com campos gravados pelo servidor. Regra testável em `linhaConsomeQuota` (`_shared/ai-usage.ts`):
    - não consomem: `denied`/`skipped`/`rate_limited`/`budget_denied`/`circuit_open` (sem chamada ao provedor) e retry da fila (`attempt > 1`; `claim_ai_jobs` incrementa, 1ª execução = 1);
    - consomem: `success`, `error`, `request_error`, `fallback`, `cancelled`, ação calculada e stream sem medição; linha sem `attempt` (chamada HTTP) conta.
  - Status reais gravados conferidos em produção (01/12/2026, só leitura): `success`, `error`, `circuit_open`, `request_error`, `fallback`; `status` é NOT NULL.
  - NÃO agrupa por `request_id`: ele vem do header `x-ai-request-id` (cliente); repetir o mesmo uuid faria o dia inteiro valer 1 ação.
  - Fora:
    - fallback não tem marca separada de "salto": o `ai-proxy` grava UMA linha por pedido (status `fallback` = quem atendeu) e ela conta como a ação — não há linha duplicada a descontar;
    - não agrupa por `job_id`: exigiria baixar linhas (ou DDL/RPC com `count(distinct)`); retry já é excluído por `attempt`;
    - fail-open em erro de infra MANTIDO — decisão de produto (fail-open x fail-closed) segue pendente;
    - sem índice composto (user_id, function_name, created_at); a consulta usa os índices simples existentes.
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Quota por ação (não por linha de log).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Separar ação, tentativa e cobrança na quota
- **Existe hoje** (evidência da auditoria): contaParaQuota existe (ai-usage.ts:1077) mas a guarda conta linhas de ai_usage_logs e falha aberta em erro (_shared/ai-guards.ts:224-245)
- **Falta**: Usar a regra na guarda; decidir fail-open
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Tentativas/fallback queimam a cota do usuário; erro de infra libera gasto

## Dependências

Nenhuma registrada.

## Critério de aceite

- Separar ação, tentativa e cobrança na quota
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3491) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3491
