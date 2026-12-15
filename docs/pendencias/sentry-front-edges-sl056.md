# SL-056 — Sentry front + edges

<<<<<<< HEAD
- **Estado**: BLOQUEADO (12/12/2026 — dependência nova + conta)
=======
- **Estado**: IMPLEMENTADO (reverificado em 15/12/2026)
>>>>>>> b3ee9817a16 (feat(obs): transporte de erros para Sentry nas edges e no front (sl031/sl037/sl056))
- **Prioridade**: P1
- **Anexo**: 07 · **Seção**: 3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos

## Descrição e origem

Sentry front + edges.

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: SDK, túnel, release tagging, breadcrumbs catalog.
- **Existe hoje** (evidência da auditoria): `src/components/integrations/SentryIntegrationView.tsx:33-36` dizia "não existe integração real"; 0 `@sentry`; erro do front ia só para `audit_logs` (errorReporter).

## Implementado em 15/12/2026

**Por que transporte próprio em vez do SDK**: `@sentry/react`/`@sentry/deno` seriam dependência nova num projeto que ainda não tem DSN. O protocolo de envelope do Sentry é HTTP puro — então o transporte usa só `fetch` nativo: zero dependência, zero mudança de bundle, e o dia em que o DSN existir nada é reescrito.

| Planejado | Onde ficou |
|---|---|
| SDK | `supabase/functions/_shared/sentry-transport.ts` (edges) e `src/lib/sentryTransport.ts` (front) — protocolo de envelope emitido à mão |
| Release tagging | `releaseTag()` no edge (`SENTRY_RELEASE` > `DENO_DEPLOYMENT_ID`) e `__ZAPP_BUILD_ID__` no front |
| Breadcrumbs catalog | `BREADCRUMBS_CATALOGO` — catálogo FECHADO (`edge_invoke`, `edge_reject`, `ai_call`, `ai_fallback`, `evolution_send`, `evolution_webhook`, `db_rpc`); chave fora dele é descartada por `criarBreadcrumb()` |
| Túnel | **não feito de propósito**: exige domínio/rota na Vercel (infra, regra 8). Sem ele o envio vai direto ao ingest do Sentry, que é o caminho normal |

**Onde está ligado (não é código morto):**

- Edges: `_shared/observability.ts` → `errorResponseWithRequestId`, no ramo `status >= 500`, envia com o `requestId` de correlação como tag `request_id`.
- Front: `src/lib/errorReporter.ts` → `reportClientError`, depois do `logAudit` que já grava em `audit_logs` (o Sentry é espelho, não substituto).

**Garantias (fail-closed e sem regressão):**

- Sem `SENTRY_DSN`/`VITE_SENTRY_DSN`: `enviarEventoSentry` devolve `false` e **não faz requisição** — o comportamento de hoje é idêntico ao de antes.
- Nunca lança: DNS quebrado, timeout (3 s) e 5xx do Sentry são `false`. Reportar erro não pode virar erro.
- Todo texto sai redigido (`redactSegredos`/`redactDocumentosValue` nas edges, `redactPII`/`redactPIIValue` no front): token e CPF/CNPJ não chegam ao Sentry.
- DSN malformada (sem chave, `http://`, lixo) é recusada por `parseDsn` — não vira requisição para host arbitrário.

**Testes que cobrem o contrato:** `_shared/sentry-transport.test.ts` (9 casos, deno) e `src/lib/__tests__/sentryTransport.test.ts` (6 casos, vitest). Rodados: deno 27/27 (com `observability.test.ts`), vitest 13/13 (com `errorReporter.test.ts`), `tsc -p tsconfig.app.json` e `deno check` sem erro.

## O que falta (não é código)

<<<<<<< HEAD
- SDK, túnel, release tagging, breadcrumbs catalog.
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Reverificação 12/12/2026

Bloqueio técnico medido: **não existe nenhum pacote `@sentry/*` no `package.json`**. Só existe a tela de configuração `SentryIntegrationView.tsx`, que não instrumenta nada.

Instrumentar front e edges de verdade exige dependência nova e um projeto/DSN Sentry (conta + custo) — aviso obrigatório antes de instalar, e regra 8 para o segredo.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: NÃO IMPLEMENTADO
=======
Configurar `SENTRY_DSN` (secret das edges), `VITE_SENTRY_DSN` (build do front) e, opcionalmente, `SENTRY_RELEASE`/`SENTRY_ENVIRONMENT`. **Não verificado**: envio real a um projeto Sentry — não existe DSN neste repositório, então nenhum evento foi entregue de fato.

A tela `SentryIntegrationView.tsx` continua marcada **Demonstração** de propósito: ela não persiste o DSN no banco (o DSN é env de build/deploy). O texto dela sobre "integração real" passa a valer só para *essa tela de configuração*, não para o transporte.
>>>>>>> b3ee9817a16 (feat(obs): transporte de erros para Sentry nas edges e no front (sl031/sl037/sl056))
