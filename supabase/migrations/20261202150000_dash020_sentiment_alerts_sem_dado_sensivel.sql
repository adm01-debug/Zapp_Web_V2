-- 20261202150000_dash020_sentiment_alerts_sem_dado_sensivel
--
-- DASH-020 (docs/pendencias/minimizar-dados-sensa-veis-dash020.md) — "só campos
-- necessários". A metade do FRONT foi entregue (useAIStats monta o alerta com 3
-- campos; useSentimentData passou a montar com 6 nesta mesma PR), mas a camada
-- declarada do item é BANCO e a RPC continuava devolvendo o `details` inteiro:
--
--   SELECT a.id, a.entity_id, a.created_at, a.details FROM public.audit_logs a ...
--
-- O `details` de um alerta de sentimento carrega telefone do cliente, ids internos
-- e o payload bruto. O front descarta o que não usa, mas o dado SAI do banco e
-- atravessa a rede até o navegador do supervisor. Conferido em produção com
-- `pg_get_functiondef` em 02/12/2026.
--
-- O que muda: a RPC projeta o `details` por ALLOWLIST das 6 chaves que as duas
-- telas de fato renderizam (`SentimentAlertsDashboard`, `SentimentTabContent`):
-- contact_name, sentiment_score, consecutive_low, agent_name, message, email_sent.
-- `contact_phone` sai — nenhuma tela o mostra.
--
-- Projeção por `jsonb_each` + allowlist, não por `-` (remoção): chave nova que
-- alguém acrescentar ao alerta no futuro NÃO vaza por omissão. Chave ausente
-- continua ausente (não vira null): o front trata ausência, e inventar campo
-- violaria a regra IA-023.
--
-- Assinatura, nome, tipo de retorno, volatilidade, SECURITY DEFINER, search_path e
-- a guarda `is_admin_or_supervisor(auth.uid())` ficam IDÊNTICOS: nenhum chamador
-- muda de contrato, nenhum grant muda. Só o conteúdo da coluna `details` encolhe.
--
-- Ordem (Regra 6 de docs/agentes/banco.md): arquivo -> PR -> merge -> deploy do
-- código -> apply. Como o front já ignora as chaves extras, aplicar antes ou depois
-- do deploy dá o mesmo resultado na tela; o apply é manual pela sessão principal.
--
-- rollback:
--   CREATE OR REPLACE FUNCTION public.dashboard_sentiment_alerts(p_since timestamptz DEFAULT NULL)
--   RETURNS TABLE(id uuid, entity_id uuid, created_at timestamptz, details jsonb)
--   LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $f$
--     SELECT a.id, a.entity_id, a.created_at, a.details
--     FROM public.audit_logs a
--     WHERE public.is_admin_or_supervisor(auth.uid())
--       AND a.action = 'sentiment_alert'
--       AND (p_since IS NULL OR a.created_at >= p_since)
--     ORDER BY a.created_at DESC;
--   $f$;

CREATE OR REPLACE FUNCTION public.dashboard_sentiment_alerts(p_since timestamp with time zone DEFAULT NULL::timestamp with time zone)
RETURNS TABLE(id uuid, entity_id uuid, created_at timestamp with time zone, details jsonb)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT
    a.id,
    a.entity_id,
    a.created_at,
    CASE
      WHEN a.details IS NULL THEN NULL::jsonb
      ELSE COALESCE(
        (
          SELECT jsonb_object_agg(e.key, e.value)
          FROM jsonb_each(a.details) AS e(key, value)
          WHERE e.key IN (
            'contact_name',
            'sentiment_score',
            'consecutive_low',
            'agent_name',
            'message',
            'email_sent'
          )
        ),
        '{}'::jsonb
      )
    END AS details
  FROM public.audit_logs a
  WHERE public.is_admin_or_supervisor(auth.uid())
    AND a.action = 'sentiment_alert'
    AND (p_since IS NULL OR a.created_at >= p_since)
  ORDER BY a.created_at DESC;
$function$;
