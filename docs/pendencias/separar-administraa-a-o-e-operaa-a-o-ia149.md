# IA-149 — Separar administração e operação

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR 3508
  - Feito: na aba "Gestão IA" o CRUD de provedores (`AIProvidersManager.tsx`) só monta para admin — mesma regra da RLS de `ai_providers`; o supervisor vê um aviso e continua com o painel de saúde (operação). A consulta de provedores nem roda para quem não é admin.
  - Matriz de papéis em `src/components/settings/__tests__/AIProvidersManager.papeis.test.tsx` (admin, supervisor, carregando); agente sem a aba segue coberto em `SettingsView.test.tsx`.
  - Fora: `useActiveAIProvider` em outras telas ainda lê `ai_providers` e volta vazio para não-admin (anterior a este item).
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Separar administração e operação.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Config de modelos só a perfis autorizados
- **Existe hoje** (evidência da auditoria): ai_providers admin-only
- **Falta**: Matriz de teste de papéis
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Config de modelos só a perfis autorizados
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR 3508
