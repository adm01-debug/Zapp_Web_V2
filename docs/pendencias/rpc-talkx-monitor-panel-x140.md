# X140 — RPC talkx_monitor_panel

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)

## Descrição e origem

RPC talkx_monitor_panel.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`NÃO IMPLEMENTADO`) vinha da auditoria de
12/10/2026 e **não foi reverificado desde então**. A entrega foi feita depois, por outra
sessão, e o documento ficou para trás.

- **Lacuna que o documento declarava**: ? (Existe hoje: Nada)
- **Prova de hoje**: A RPC EXISTE no banco oficial: public.talkx_monitor_panel(p_campaign_id uuid, p_window_minutes integer, p_bucket text, p_day date, p_segment_id uuid) RETURNS jsonb, plpgsql STABLE SECURITY DEFINER; o corpo declara KPIs (v_sent/v_delivered/v_replied/v_failed/v_skipped/v_remaining/v_optouts), série (v_series, v_spark) e saúde (v_state, v_conn, v_last_activity), cobrindo os 3 pontos do critério. Migrations supabase/migrations/20261010060000_talkx_monitor_panel.sql e 20261011003003_talkx_monitor_panel_engine_health.sql. Está LIGADA ponta a ponta: src/hooks/integrations/useTalkXMonitorPanel.ts:113 chama supabase.rpc('talkx_monitor_panel'), src/components/talkx/TalkXLiveMonitor.tsx:25,139 consome o hook, e TalkXLiveMonitor é renderizado em src/components/talkx/TalkXView.tsx:47,489. Testes: src/hooks/integrations/__tests__/useTalkXMonitorPanel.test.ts, src/components/talkx/__tests__/TalkXLiveMonitor.painelRpc.test.tsx e scripts/db-audit/talkx-monitor-panel.test.sh.

Conferido por reverificação com refutação adversarial: a afirmação "já está pronto" foi
submetida a duas lentes independentes (ligação ponta a ponta e cobertura do escopo) e
**nenhuma conseguiu derrubá-la**. Um item cujo componente existisse sem estar ligado, ou
cuja entrega cobrisse só parte do critério de aceite, teria voltado para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: KPIs, séries, saúde do worker
- **Existe hoje** (evidência da auditoria): Nada
- **Falta**: ?
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Monitor depende de leituras limitadas

## Dependências

Nenhuma registrada.

## Critério de aceite

- KPIs, séries, saúde do worker
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Lacuna que o documento declarava**: é (Existe hoje: Nada)  <!-- r4062 -->
- **Falta**: é  <!-- r4062 -->
