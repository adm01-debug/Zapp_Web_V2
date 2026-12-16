# 055 — Logs de segurança/alertas de ACL

- **Estado**: ENTREGUE
- **Prioridade**: P3
- **Anexo**: 07 · **Seção**: 3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos

## Descrição e origem

Logs de segurança/alertas de ACL.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: tabelas dedicadas
- **Existe hoje** (evidência da auditoria): só audit_logs
- **Falta**: nada — o que o item descrevia já existe em main.
- **Nota**: as "tabelas dedicadas" que o item pedia existem em produção: `security_alerts` e `security_acl_alerts` (ambas em `information_schema.tables`, conferidas em 12/12/2026). Têm UI: `src/components/security/SecurityOverview.tsx:96`, `RateLimitRealtimeAlerts.tsx:65`, `AclAlertsPanel.tsx` (`ACL_ALERTS_TABLE`) com teste `AclAlertsPanel.test.tsx` e `src/lib/securityAlerts.ts`. Não é "só `audit_logs`" como o ledger dizia.
- **Verificação byte-a-byte**: feita em 12/12/2026 — código (e banco, quando citado) conferido item a item.

## Camadas afetadas

banco, RLS/permissões

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- tabelas dedicadas
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3844 --> - **Falta**: —
<!-- origem 3844 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
