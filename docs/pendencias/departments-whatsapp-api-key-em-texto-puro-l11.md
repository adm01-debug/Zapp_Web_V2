# L11 — departments.whatsapp_api_key em texto puro

- **Estado**: ENTREGUE — IMPLEMENTADO (10/12/2026) — reverificado nesta sessão
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.2 Registro de achados IA-003 / lacunas IA-004 (residuais)

## Descrição e origem

departments.whatsapp_api_key em texto puro.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.2 Registro de achados IA-003 / lacunas IA-004 (residuais)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Vault
- **Existe hoje** (evidência da auditoria): —
- **Falta**: Nada — reverificado em 10/12/2026 (resistiu a refutacao adversarial): Migration supabase/migrations/20261205210000_sl062_departments_segredo_vault.sql (SL-062) na branch main (commit 444ab9a33b, PR #3713, e origem 45143f9f04 "feat(db): mover segredo do WhatsApp de departamento para o Vault (SL-062)"): adiciona departments.whatsapp_api_key_vault_id… — Duplicata de SL-062.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

functions, integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Vault
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (10/12/2026) — reverificado nesta sessão
