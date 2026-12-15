# 039 — Self-test HMAC de webhooks

- **Estado**: ENTREGUE
- **Prioridade**: P3
- **Anexo**: 07 · **Seção**: 3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos

## Descrição e origem

Self-test HMAC de webhooks.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Páginas + self-test
- **Existe hoje** (evidência da auditoria): webhook-diagnostic/helpers; sem self-test
- **Falta**: nada — o que o item descrevia já existe em main.
- **Nota**: o autoteste existe como AÇÃO NO SERVIDOR: `supabase/functions/webhook-diagnostic/index.ts:81` trata `action === 'selftest'` e faz o round-trip com o evento reservado `selftest` e `instanceToken` (as mesmas credenciais do webhook), devolvendo `ok/status/latencyMs` (T-25a0a972). Coberto por `supabase/functions/webhook-diagnostic/selftest.test.ts`.
- **Verificação byte-a-byte**: feita em 12/12/2026 — código (e banco, quando citado) conferido item a item.

## Camadas afetadas

functions, integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Páginas + self-test
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3844 --> - **Falta**: —
<!-- origem 3844 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
