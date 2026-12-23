# E53 — Card "Sessões Search Box / 500" no dashboard admin

- **Estado**: NÃO IMPLEMENTADO
- **Em andamento**: PR #3885 (trata deste item; conferir o estado antes de refazer)
- **Prioridade**: P3
- **Anexo**: 05 · **Seção**: 3.5 Mapa / Search Box — Finalização (100)

## Descrição e origem

Card "Sessões Search Box / 500" no dashboard admin.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.5 Mapa / Search Box — Finalização (100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Card
- **Existe hoje** (evidência da auditoria): Registrado como não feito (#1507)
- **Falta**: nada.
- **Entregue em 12/12/2026**: aba **Search Box** no painel admin de telemetria (`src/pages/admin-telemetria/SearchboxUsagePanel.tsx`, montada em `AdminTelemetriaPage.tsx`), alimentada pelo hook `src/hooks/system/useSearchboxUsage.ts` sobre a view `public.searchbox_usage_daily` (E52). Mostra sessões do mês contra o teto grátis de 500, sessões dos últimos 30 dias, avisos de teto do mês e o consumo por dia com o dia corrente destacado. O código `guard` continua degradando a partir de 450 sessões — a tela avisa quando esse limiar foi cruzado, em vez de deixar o número "bonito".
- **Furo fechado junto**: a view estava legível por qualquer `authenticated`, mas lê `audit_logs` (admin-only por RLS) com `security_invoker` — um usuário comum recebia zero linhas em silêncio, indistinguível de "nenhuma sessão". A migration `20261213100000_e53_searchbox_usage_admin_only.sql` dá RLS à view com `is_admin_or_supervisor(auth.uid())`, a mesma porta da aba de consultas.
- **Verificação byte-a-byte**: `sessoes` e `degradacoes` vêm das mesmas `action` (`searchbox_session` / `searchbox_cost_guard`) e do mesmo fuso (`America/Sao_Paulo`) da RPC `count_searchbox_sessions_this_month`, então o número da tela é o número do guard. Teste `SearchboxUsagePanel.test.tsx` 6/6 pass.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Custo visível só por SQL/view

## Dependências

Nenhuma registrada.

## Critério de aceite

- Card
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Histórico

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3885 --> - **Estado**: IMPLEMENTADO
