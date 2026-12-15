# DASH-081 — Validar configuração de relatório

- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Validar configuração de relatório.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Nome/tipo/frequência/destinatários validados no front e back
- **Existe hoje** (evidência da auditoria): Parse simples de e-mails no front
- **Falta**: nada.
- **Reverificado (12/12/2026) — validação no banco entregue**: `supabase/migrations/20261204030000_dash081_check_config_relatorio.sql` criou CHECKs em `public.scheduled_report_configs`, conferidos em produção via `pg_constraint`: `scheduled_report_configs_frequency_check` (`daily|weekly|biweekly|monthly|custom`) e `scheduled_report_configs_report_type_check` (`performance|satisfaction|sla|conversations|agents|full|dashboard…`). Config com frequência fora do cron ou tipo fora do mapa da edge não grava mais — era o caso de `frequency = 'hourly'`, que ficava muda para sempre sem erro.
- **Verificação byte-a-byte**: constraints presentes e validadas em produção (não `NOT VALID`); o form do front segue validando antes de enviar.

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Nome/tipo/frequência/destinatários validados no front e back
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Estado**: PARCIAL  <!-- main -->
- **Falta**: Validação no banco  <!-- main -->
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).  <!-- main -->

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: PARCIAL
<!-- origem 3942 --> - **Falta**: Validação no banco
<!-- origem 3942 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3970 --> - **Em andamento**: PR #3884 (trata deste item; conferir o estado antes de refazer)
