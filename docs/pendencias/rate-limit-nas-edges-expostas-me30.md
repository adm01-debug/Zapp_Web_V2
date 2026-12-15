# M-E30 — Rate limit nas edges expostas

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3521
  - `enforceRateLimit` por IP antes de ler o corpo/verificar assinatura em `elevenlabs-webhook` (120/min), `gmail-webhook` (300/min, antes do OIDC), `whatsapp-webhook` (600/min, só POST; o GET de verificação da Meta fica livre) e `sync-call-records` (30/min, antes do Bearer); estourou → 429 + `Retry-After: 60`.
  - Prova: `supabase/functions/_shared/__tests__/webhook-rate-limit.test.ts` (9 casos: 429 sem nenhum efeito e caminho liberado até o gate 401); 8 falham sem o fix.
  - Fora: o limite é por IP e Meta/Pub/Sub saem de poucos IPs; pico acima do limite atrasa (o provedor reenvia), não perde. Deploy em produção depende do merge + `deploy-functions.yml`.
- **Prioridade**: P2
- **Anexo**: 07 · **Seção**: 3.2 PLANO_MELHORIAS_50_ETAPAS_2026-09-20 e PLANO_CORRECOES_50_ETAPAS_2026-09-16

## Descrição e origem

Rate limit nas edges expostas.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.2 PLANO_MELHORIAS_50_ETAPAS_2026-09-20 e PLANO_CORRECOES_50_ETAPAS_2026-09-16).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Limite em todo webhook
- **Existe hoje** (evidência da auditoria): evolution-webhook, talkx-link, csp-report, auth-login, fetch-link-preview têm; elevenlabs-webhook, gmail-webhook, whatsapp-webhook, sync-call-records não (grep 0)
- **Falta**: Adicionar enforceRateLimit
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Abuso/custo nos webhooks públicos

## Dependências

Nenhuma registrada.

## Critério de aceite

- Limite em todo webhook
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3521) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3521
