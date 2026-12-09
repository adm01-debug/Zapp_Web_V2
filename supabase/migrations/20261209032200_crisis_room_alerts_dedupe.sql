-- crisis_room_alerts_dedupe
-- Rollback (SQL executavel):
--   drop index if exists public.ux_crisis_room_alerts_active_metric;
--
-- Por que: o painel "Alertas de crise" da Supervisao grava 1 alerta ATIVO por metrica
-- (useCrisisRoomAlerts). Dois supervisores com a aba aberta mediriam ao mesmo tempo e a RLS
-- nao impede a duplicata; o indice parcial unico fecha isso no banco (o hook trata 23505
-- como "ja existe"). Nenhuma coluna/policy/grant muda; a tabela esta vazia em producao.
CREATE UNIQUE INDEX IF NOT EXISTS ux_crisis_room_alerts_active_metric
  ON public.crisis_room_alerts (metric_name)
  WHERE is_active;
