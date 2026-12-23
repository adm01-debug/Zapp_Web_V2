# CT-93 — Breadcrumbs catalog. + alerta no Sentry

- **Estado**: PARCIAL (reverificado em 15/12/2026)
- **Prioridade**: P2
- **Anexo**: 05 · **Seção**: 3.3 Catálogo — Finalização (CT-01..CT-100)

## Descrição e origem

Breadcrumbs catalog. + alerta no Sentry.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.3 Catálogo — Finalização (CT-01..CT-100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Sentry
- **Existe hoje** (evidência da auditoria): Não há SDK do Sentry no app (`@sentry` ausente; só um formulário de DSN em `src/components/integrations/SentryIntegrationView.tsx:81`)
- **Falta**: SDK + alerta (reverificado 10/12/2026 — zero `@sentry/*` instalado, zero `SENTRY` em env/workflows, tela de Sentry é só demonstração)

## Implementado em 15/12/2026 (o que dava para fazer sem conta externa)

Item-gêmeo do cluster Sentry (031 / 032 / SL-037 / SL-056 / L-30), resolvido junto com eles.

| Planejado | Onde ficou |
|---|---|
| SDK | dispensado de propósito: `supabase/functions/_shared/sentry-transport.ts` e `src/lib/sentryTransport.ts` emitem o envelope da Sentry com `fetch` nativo — zero dependência nova, nada a reescrever quando o DSN existir |
| Breadcrumbs catalog. | `BREADCRUMBS_CATALOGO` (`sentry-transport.ts:52`) — catálogo **fechado** com 7 chaves (`edge_invoke`, `edge_reject`, `ai_call`, `ai_fallback`, `evolution_send`, `evolution_webhook`, `db_rpc`). `criarBreadcrumb()` descarta chave fora do catálogo (`sentry-transport.ts:75`), então nada inventado entra no evento |
| Ligação real | `_shared/observability.ts` → `errorResponseWithRequestId`, ramo `status >= 500`, com `request_id` como tag; `src/lib/errorReporter.ts` → `reportClientError`, depois do `logAudit` (o Sentry é espelho do que já vai para `audit_logs`, não substituto) |

## O que falta (não é código deste repositório)

1. **DSN**: `SENTRY_DSN` (secret das edges) e `VITE_SENTRY_DSN` (build do front). Sem eles o transporte devolve `false` e não faz requisição — comportamento idêntico ao de antes.
2. **Alerta**: regra de alerta é configuração do projeto Sentry (e-mail/Slack por volume de erro), não do app. Depende da conta e do DSN.
3. **Provedor**: Sentry ou GlitchTip — decisão de produto/custo do Joaquim.

**Não verificado**: nenhum evento foi entregue a um projeto Sentry real; não existe DSN neste repositório.

PR dona: #4059.