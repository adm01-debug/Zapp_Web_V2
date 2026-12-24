# IA-102 — Roteamento determinístico

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR 3508
  - Feito: política única `supabase/functions/_shared/ai-queue-policy.ts` aplicada no `ai-auto-tag` antes de gravar `contacts.queue_id` (também para admin/supervisor): fila precisa estar entre as ativas e não pausadas oferecidas ao prompt, o chamador precisa poder rotear e, se a conexão do contato tem filas vinculadas, a fila precisa estar entre elas; erro de leitura não aplica. A decisão volta em `evidence.queueDecision`.
  - Simulação: `dryRun: true` no corpo calcula etiquetas e decisão de fila sem gravar etiquetas, contato nem notificação (consome a cota de IA).
  - Fora: "sugerir por padrão em vez de executar", modo de automação e tela de simulação (decisão de produto).
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Roteamento determinístico.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Política de fila validada
- **Existe hoje** (evidência da auditoria): Campos de fila/prioridade
- **Falta**: Política única + simulação
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

IA pode mudar fila fora da regra

## Dependências

Nenhuma registrada.

## Critério de aceite

- Política de fila validada
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR 3508
