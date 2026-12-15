# L-30 — Sentry (monitoramento de erros)

- **Estado**: PARCIAL (reverificado em 15/12/2026)
- **Prioridade**: P2
- **Anexo**: 08 · **Seção**: 3.7 Integrações e telas-fachada

## Descrição e origem

Sentry (monitoramento de erros).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.7 Integrações e telas-fachada).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: FORGOTTEN #5; 100 etapas 046/073
- **Existe hoje** (evidência da auditoria): Tela demo (`src/components/integrations/SentryIntegrationView.tsx:64,115`); nenhum `@sentry/` no `package.json`; source maps hidden (`vite.config.ts:49`)
- **Falta**: SDK + upload de source maps + release

## Implementado em 15/12/2026

Item-gêmeo do cluster Sentry (031 / 032 / SL-037 / SL-056 / CT-93), resolvido junto com eles.

| Planejado | Onde ficou |
|---|---|
| SDK | dispensado: envelope da Sentry emitido à mão em `src/lib/sentryTransport.ts` (front) e `supabase/functions/_shared/sentry-transport.ts` (edges) |
| Release | `releaseTag()` nas edges (`SENTRY_RELEASE` > `DENO_DEPLOYMENT_ID`) e `__ZAPP_BUILD_ID__` no front — o evento sai com release e environment |
| Ligação real | front: `src/lib/errorReporter.ts`; edges: `_shared/observability.ts` (`errorResponseWithRequestId`, `status >= 500`) |
| PII | todo texto sai redigido (`redactSegredos`/`redactDocumentosValue` nas edges, `redactPII`/`redactPIIValue` no front) |

## O que falta (depende do Joaquim)

1. **DSN** — `SENTRY_DSN` e `VITE_SENTRY_DSN`. Sem DSN, `enviarEventoSentry` devolve `false` sem requisição.
2. **Source maps** — hoje `vite.config.ts:48` desliga sourcemap em produção (`isProd ? false : true`). Para o stack trace chegar legível, o build precisa de `sourcemap: 'hidden'` **e** upload com `SENTRY_AUTH_TOKEN` + org/project. Isso é segredo e configuração de build (regra 8) — não vai nesta PR.
3. **Provedor** — Sentry ou GlitchTip (custo/plano).

**Não verificado**: upload de source maps e entrega real de evento (não há DSN nem token neste repositório).

PR dona: #4059.