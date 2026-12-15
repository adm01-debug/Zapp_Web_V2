# L-38 — Whitelist de IP, IP bloqueado, bloqueio por país

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 08 · **Seção**: 3.8 Segurança, LGPD e IA

## Descrição e origem

Whitelist de IP, IP bloqueado, bloqueio por país.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.8 Segurança, LGPD e IA).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: CSF 24.6–24.8 ✅, README "Geo-blocking"
- **Existe hoje** (evidência da auditoria): RPC resolve_network_policy (migration 20261004182245) consumida só por auth-login (supabase/functions/_shared/request-policy.ts:132); requireAuth das Edges não aplica (cartão 27.3 da própria migration)
- **Falta**: ~~aplicar no requireAuth~~ — RPC resolve_network_policy já é aplicada dentro de requireAuth (validation.ts:534-558), antes de qualquer efeito do handler — herdada automaticamente pelas 23 Edge Functions que chamam requireAuth, não só auth-login. Implementado no commit 025d0258dc (16/10), antes da criação deste doc (20/11). Testes Deno: 24/24 + 18/18 passaram. UI (IPWhitelistPanel/BlockedIPsPanel/GeoBlockingPanel) já existe.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, RLS/permissões, functions, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Bloqueio vale só no momento do login

## Dependências

Nenhuma registrada.

## Critério de aceite

- CSF 24.6–24.8 ✅, README "Geo-blocking"
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
