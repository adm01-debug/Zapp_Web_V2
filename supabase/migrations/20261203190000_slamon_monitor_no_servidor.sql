-- 20261204170000_slamon_monitor_no_servidor
--
-- SLA-MON (P1) — o monitor de violação de SLA passa a rodar no SERVIDOR.
--
-- Causa medida (05/12/2026):
--   * O único monitor era `src/hooks/business/useWarRoomAlerts.ts`, no navegador,
--     checando a cada 60 s. Sem nenhum admin/supervisor com o War Room aberto,
--     ninguém era avisado de violação de SLA — o alerta dependia de tela aberta.
--   * A identidade do incidente (`sla-monitor:v1:<hash do conjunto de ids
--     violados>`) e a chave de dedupe (`warroom_alerts.dedupe_key`, único parcial
--     `ux_warroom_alerts_dedupe_key`) já existiam: o hook grava idempotente.
--     Faltava o mesmo cálculo do lado do servidor.
--
-- O que esta migration faz:
--   1. `public.sla_monitor_check()` — SECURITY DEFINER, sem parâmetro: lê as
--      conversas com `first_response_breached`, calcula a MESMA chave do hook
--      (FNV-1a 32 bits em duas passadas, com separador após cada id, ids
--      ordenados) e grava no máximo UM alerta por incidente. Reexecução com o
--      mesmo conjunto cai na unique parcial e devolve `'existe'`.
--   2. Agenda `slamon-monitor` via pg_cron a cada 15 min.
--   3. EXECUTE fechado para PUBLIC/anon/authenticated: só service_role e o cron
--      rodam (o alerta é de sistema, não de um usuário).
--
-- Compatibilidade com o hook: alerta gravado pelo servidor ocupa a mesma chave,
-- então o navegador deixa de recriar o incidente (e vice-versa). O payload do
-- realtime é o mesmo, então som e notificação continuam acontecendo.
--
-- Rollback:
--   SELECT cron.unschedule('slamon-monitor');
--   DROP FUNCTION IF EXISTS public.sla_monitor_check();

-- ---------------------------------------------------------------------------
-- 1) Hash idêntico ao de src/lib/slaIncidentKey.ts
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sla_incident_key(p_ids text[])
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public'
AS $fn$
DECLARE
  v_id text;
  v_i int;
  v_c int;
  v_h1 bigint := 2166136261;   -- 0x811c9dc5
  v_h2 bigint := 3266489909;   -- 0xc2b2ae35
  v_h bigint;
BEGIN
  -- `[...ids].sort()` do JS ordena por UTF-16; id de conversa é uuid em ASCII
  -- minúsculo, onde `COLLATE "C"` dá a mesma ordem.
  FOR v_id IN SELECT t.v FROM unnest(p_ids) AS t(v) ORDER BY t.v COLLATE "C" LOOP
    FOR v_i IN 0 .. char_length(v_id) - 1 LOOP
      -- char_code_at: semântica UTF-16 (o id é ASCII, mas o cálculo é literal)
      v_c := ascii(substr(v_id, v_i + 1, 1));

      -- passada 1: Math.imul(h1 ^ c, 0x01000193)
      v_h := (v_h1 # v_c)::bigint;
      v_h1 := ((v_h & 4294967295) * 16777619) & 4294967295;

      -- passada 2: Math.imul(h2 ^ (c + i), 0x27d4eb2d)
      -- (o ^ é aplicado DEPOIS de somar i: h2 ^ (c + i), nunca (h2 ^ c) + i)
      v_h := (v_h2 # (((v_c + v_i)) & 4294967295))::bigint;
      v_h2 := ((v_h & 4294967295) * 698296877) & 4294967295;
    END LOOP;

    -- 0x2c (virgula): separador para ['a','bc'] != ['ab','c']
    v_h := (v_h1 # 44)::bigint;
    v_h1 := ((v_h & 4294967295) * 16777619) & 4294967295;

    v_h := (v_h2 # 44)::bigint;
    v_h2 := ((v_h & 4294967295) * 698296877) & 4294967295;
  END LOOP;

  -- to_hex(bigint) sai em complemento de dois (16 digitos) quando o bit alto esta
  -- ligado; to_hex(int) devolve o hex natural. O cast int e seguro so DEPOIS do & .
  RETURN 'sla-monitor:v1:' || public.sla_hex32(v_h1) || public.sla_hex32(v_h2);
END
$fn$;

-- Hex de 8 digitos equivalente a `(x >>> 0).toString(16).padStart(8,'0')`.
-- Necessario porque to_hex(bigint) usa complemento de dois quando o bit 31 esta
-- ligado (saida de 16 digitos) e to_hex(int) estoura em valores > 2147483647.
CREATE OR REPLACE FUNCTION public.sla_hex32(p_valor bigint)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $hex$
DECLARE
  v_resto bigint := p_valor & 4294967295;
  v_saida text := '';
  v_dig int;
BEGIN
  IF v_resto = 0 THEN
    RETURN '00000000';
  END IF;
  WHILE v_resto > 0 LOOP
    v_dig := (v_resto % 16)::int;
    v_saida := substr('0123456789abcdef', v_dig + 1, 1) || v_saida;
    v_resto := v_resto / 16;
  END LOOP;
  RETURN lpad(v_saida, 8, '0');
END
$hex$;

-- ---------------------------------------------------------------------------
-- 2) Monitor: grava no máximo um alerta por incidente
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sla_monitor_check()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_ids text[];
  v_total int;
  v_chave text;
BEGIN
  SELECT coalesce(array_agg(s.id::text), ARRAY[]::text[])
    INTO v_ids
    FROM public.conversation_sla s
   WHERE s.first_response_breached IS TRUE;

  v_total := coalesce(array_length(v_ids, 1), 0);
  IF v_total = 0 THEN
    RETURN 'sem-violacao';
  END IF;

  v_chave := public.sla_incident_key(v_ids);

  -- Precheck: alerta já existe (inclusive dispensado) = incidente representado.
  IF EXISTS (SELECT 1 FROM public.warroom_alerts w WHERE w.dedupe_key = v_chave) THEN
    RETURN 'existe';
  END IF;

  INSERT INTO public.warroom_alerts (alert_type, title, message, source, dedupe_key)
  VALUES (
    'critical',
    v_total || ' SLA(s) Violado(s)',
    'Existem ' || v_total || ' conversas com SLA violado que precisam de atenção imediata.',
    'sla-monitor',
    v_chave
  );

  RETURN 'criado';
EXCEPTION WHEN unique_violation THEN
  -- Corrida com o navegador ou com outro ciclo: a chave é a trava final.
  RETURN 'existe';
END
$fn$;

COMMENT ON FUNCTION public.sla_monitor_check() IS
  'SLA-MON: monitor de violacao de SLA no servidor. Calcula a chave do incidente com a mesma funcao do navegador (sla_incident_key) e grava no maximo um alerta por incidente em warroom_alerts.';

COMMENT ON FUNCTION public.sla_incident_key(text[]) IS
  'SLA-MON: FNV-1a 32 bits em duas passadas sobre os ids ordenados (espelho de src/lib/slaIncidentKey.ts).';

REVOKE ALL ON FUNCTION public.sla_monitor_check() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sla_monitor_check() TO service_role;
REVOKE ALL ON FUNCTION public.sla_incident_key(text[]) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) Agendamento (só quando pg_cron existe)
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'SLA-MON: pg_cron ausente — agendamento nao aplicado neste ambiente.';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'slamon-monitor') THEN
    PERFORM cron.unschedule('slamon-monitor');
  END IF;

  PERFORM cron.schedule(
    'slamon-monitor',
    '*/15 * * * *',
    $cron$ SELECT public.sla_monitor_check(); $cron$
  );
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SLA-MON: agendamento nao aplicado (%) — cron fica para o ambiente.', SQLERRM;
END
$$;
