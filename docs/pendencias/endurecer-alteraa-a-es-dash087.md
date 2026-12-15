# DASH-087 — Endurecer alterações

- **Estado**: ENTREGUE (12/12/2026)
- **Prioridade**: P3
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Endurecer alterações.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Confirmar exclusão + checar linhas afetadas
- **Existe hoje**: `src/hooks/dashboard/useScheduledReportConfigs.ts:145-151` — `delete().eq('id', id).select('id')` e `if (!data || data.length === 0) throw new Error('Relatório não encontrado ou sem permissão para excluir')`; o comentário DASH-087 documenta que sem o `select` um delete barrado pela RLS “aconteceria” sem erro.
- **Confirmação**: `src/components/dashboard/ScheduledReportsManager.tsx:292` — o botão Excluir fica dentro de `AlertDialog` (ação destrutiva só depois do diálogo).
- **Teste**: `ScheduledReportsManager.test.tsx:105` cobre “Excluir no diálogo chama deleteConfig.mutate com o id”.
- **Verificação byte-a-byte**: feita em 12/12/2026 — exclusão confirmada e afetada por RLS tratada como erro; nada pendente.

## Camadas afetadas

jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

"Removido" sem remover

## Dependências

Nenhuma registrada.

## Critério de aceite

- Confirmar exclusão, checar linhas
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Histórico

- **12/12/2026** — Fechado ENTREGUE com verificação byte-a-byte no código de `origin/main`.

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Estado**: PARCIAL  <!-- main -->
- **Planejado**: Confirmar exclusão, checar linhas  <!-- main -->
- **Existe hoje** (evidência da auditoria): Delete sem checar linhas afetadas (useScheduledReportConfigs.ts:52-56)  <!-- main -->
- **Falta**: Checagem  <!-- main -->
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).  <!-- main -->

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: PARCIAL
<!-- origem 3942 --> - **Planejado**: Confirmar exclusão, checar linhas
<!-- origem 3942 --> - **Existe hoje** (evidência da auditoria): Delete sem checar linhas afetadas (useScheduledReportConfigs.ts:52-56)
<!-- origem 3942 --> - **Falta**: Checagem
<!-- origem 3942 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3970 --> - **Em andamento**: PR #3899 (trata deste item; conferir o estado antes de refazer)
