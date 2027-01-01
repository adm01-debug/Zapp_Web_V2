-- 20270101190000_E332_retorno_envio_externo
-- E332 — devolver ENTREGA, LEITURA e FALHA das mensagens enviadas por outros
-- sistemas (consumidores do canal externo do Zapp).
--
-- Causa medida antes desta migration:
--   * `external_message_log` nasce em 'sending', vira 'sent' ou 'failed' e MORRE
--     ali. O recibo do WhatsApp (`messages.update` -> `handleMessagesUpdate`) so
--     casava com `messages`/`talkx_recipients`/`multiplix_*`: o
--     `provider_message_id` gravado no envio externo nunca era consultado, entao
--     entregue/lido do consumidor ficava em zero mesmo com a mensagem lida.
--   * o consumidor so tinha o 202 de aceite: nao havia como perguntar o estado
--     de um envio feito, e nao havia aviso nenhum por mudanca de estado.
--
-- O que entra (fonte UNICA: `external_message_log`, a mesma linha que o envio ja
-- usa como claim de idempotencia — nada de tabela paralela de estado):
--   1. `delivery_status` ('pending'|'sent'|'delivered'|'read'|'failed') +
--      `delivered_at`/`read_at`/`failed_at`/`updated_at`. `status` continua sendo
--      a resposta do provedor no envio; `delivery_status` e o estado observado e
--      so pode AVANCAR (lido > entregue > enviado > pendente; falha nao apaga
--      entregue/lido ja visto). Backfill dos envios ja 'sent' para
--      delivery_status='sent', sem tocar em 'failed'/'sending'.
--   2. `external_message_events` — uma linha por transicao ACEITA, com
--      `evento_id` da outbox do kit (`public.outbox`), o que da idempotencia
--      gratuita ao aviso: reentrega do mesmo recibo nao gera segundo aviso.
--   3. `external_message_consumidores` — para onde avisar cada sistema. O
--      SEGREDO nunca fica no banco: so o NOME da variavel de ambiente da edge
--      (mesma regra do kit em `evento_destinos.segredo_env`).
--   4. RPCs (todas SECURITY DEFINER, service_role apenas, `search_path` fixo):
--      `external_message_record_receipt` (recibo do WhatsApp por
--      provider_message_id + instancia, idempotente, devolve false quando nao
--      casa com envio externo — o caminho normal do Zapp nao muda),
--      `external_message_status` (consulta do consumidor, escopada no PROJECT:
--      mensagem de outro sistema responde NOT_FOUND, nunca "sem permissao",
--      para nao revelar existencia), `external_message_status_varios` (lote) e
--      `external_message_marcar_falhas_pendentes` (varre ao final do cron do
--      despachante e avisa o que ficou preso em 'sending').
--   5. Gatilho `external_message_events_notificar`: o aviso sai pelo kit de
--      eventos que ja existe (`eventos_publicar` -> outbox -> despachante
--      assinado), com tipo `mensagem.externa.<estado>` e chave de negocio
--      `envio:<id>:<estado>` (repetir o mesmo fato devolve o mesmo evento).
--
-- Nao toca: `messages`, `talkx_*`, `multiplix_*`, o kit de eventos, as edges de
-- envio (`external-send-message`, `integration-messages`). Nenhum dado apagado.
--
-- rollback: supabase/voltas/volta-20270101190000_E332_retorno_envio_externo.sql

-- ─────────────────────────────────────────────────────────────────────────────
-- 1) Estado observado da entrega
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.external_message_log
  ADD COLUMN IF NOT EXISTS delivery_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS delivered_at    timestamptz,
  ADD COLUMN IF NOT EXISTS read_at         timestamptz,
  ADD COLUMN IF NOT EXISTS failed_at       timestamptz,
  ADD COLUMN IF NOT EXISTS updated_at      timestamptz NOT NULL DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.external_message_log'::regclass
       AND conname = 'external_message_log_delivery_status_check'
  ) THEN
    ALTER TABLE public.external_message_log
      ADD CONSTRAINT external_message_log_delivery_status_check
      CHECK (delivery_status IN ('pending', 'sent', 'delivered', 'read', 'failed'));
  END IF;
END $$;

-- Backfill: o que o envio ja confirmou nasce como 'sent'; 'failed' e 'sending'
-- ficam com o estado padrao de cada um. So preenche o que ainda esta 'pending'.
UPDATE public.external_message_log
   SET delivery_status = 'sent',
       updated_at = now()
 WHERE status = 'sent'
   AND delivery_status = 'pending';

UPDATE public.external_message_log
   SET delivery_status = 'failed',
       failed_at = COALESCE(failed_at, completed_at, created_at),
       updated_at = now()
 WHERE status = 'failed'
   AND delivery_status = 'pending';

COMMENT ON COLUMN public.external_message_log.delivery_status IS
  'E332: estado observado do envio externo (pending|sent|delivered|read|failed). Fonte UNICA de consulta e aviso; so avanca. `status` segue sendo a resposta do provedor no envio.';

-- O recibo chega pelo provider_message_id + instancia: e por aqui que o webhook
-- encontra a linha do envio externo.
CREATE INDEX IF NOT EXISTS external_message_log_provider_idx
  ON public.external_message_log (instance_id, provider_message_id)
  WHERE provider_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS external_message_log_project_status_idx
  ON public.external_message_log (project, created_at DESC);

-- ─────────────────────────────────────────────────────────────────────────────
-- 2) Trilha das transicoes aceitas (idempotencia do aviso pela evento_id)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.external_message_events (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id    uuid NOT NULL REFERENCES public.external_message_log(id) ON DELETE CASCADE,
  project       text NOT NULL,
  evento        text NOT NULL CHECK (evento IN ('sent', 'delivered', 'read', 'failed')),
  delivery_status text NOT NULL,
  evento_id     uuid,
  criado_em     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (message_id, evento)
);

COMMENT ON TABLE public.external_message_events IS
  'E332: uma linha por transicao ACEITA de estado do envio externo. A UNIQUE (message_id, evento) impede segundo aviso para o mesmo fato; evento_id aponta a linha da outbox do kit.';

CREATE INDEX IF NOT EXISTS external_message_events_project_idx
  ON public.external_message_events (project, criado_em DESC);

-- ─────────────────────────────────────────────────────────────────────────────
-- 3) Para onde avisar cada consumidor (segredo so pelo NOME da variavel)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.external_message_consumidores (
  project        text PRIMARY KEY REFERENCES public.external_projects(slug) ON UPDATE CASCADE,
  destino_eventos text,
  ativo          boolean NOT NULL DEFAULT true,
  criado_em      timestamptz NOT NULL DEFAULT now(),
  atualizado_em  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.external_message_consumidores IS
  'E332: mapa consumidor do canal externo -> destino do kit de eventos (public.evento_destinos.nome, que define a URL e o SEGREDO por nome de variavel de ambiente). Linha ausente = o consumidor so consulta, nao recebe aviso.';

ALTER TABLE public.external_message_consumidores ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.external_message_consumidores FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.external_message_consumidores TO service_role;
-- O painel admin ja lista o ecossistema externo; leitura fica com quem ja ve isso.
GRANT SELECT ON public.external_message_consumidores TO authenticated;
DROP POLICY IF EXISTS external_message_consumidores_admin_read ON public.external_message_consumidores;
CREATE POLICY external_message_consumidores_admin_read ON public.external_message_consumidores
  FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));

ALTER TABLE public.external_message_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.external_message_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.external_message_events TO service_role;
GRANT SELECT ON public.external_message_events TO authenticated;
DROP POLICY IF EXISTS external_message_events_admin_read ON public.external_message_events;
CREATE POLICY external_message_events_admin_read ON public.external_message_events
  FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));

-- ─────────────────────────────────────────────────────────────────────────────
-- 4) Recibo do provedor -> estado do envio externo
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.external_message_record_receipt(
  p_provider_message_id text,
  p_connection_id       uuid,
  p_event               text
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_provider text := NULLIF(btrim(coalesce(p_provider_message_id, '')), '');
  v_instance text;
  v_row      public.external_message_log;
  v_rank_atual int;
  v_rank_novo  int;
  v_novo_status text;
  v_now      timestamptz := statement_timestamp();
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;
  IF v_provider IS NULL OR length(v_provider) > 512 OR p_connection_id IS NULL THEN
    RAISE EXCEPTION 'invalid_external_message_receipt' USING ERRCODE = '22023';
  END IF;
  IF p_event NOT IN ('delivered', 'read', 'failed') THEN
    RAISE EXCEPTION 'invalid_external_message_event' USING ERRCODE = '22023';
  END IF;

  -- A instancia do webhook e a conexao do Zapp: o envio externo vive por instance_id.
  SELECT wc.instance_id INTO v_instance
    FROM public.whatsapp_connections wc
   WHERE wc.id = p_connection_id;
  IF v_instance IS NULL THEN
    RETURN false;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(v_provider, 0));

  SELECT * INTO v_row
    FROM public.external_message_log l
   WHERE l.instance_id = v_instance
     AND l.provider_message_id = v_provider
     AND l.status = 'sent'
   ORDER BY l.created_at DESC
   LIMIT 1
   FOR UPDATE;
  IF v_row.id IS NULL THEN
    -- Nao e envio externo: o caminho normal do Zapp segue sem nada mudar.
    RETURN false;
  END IF;

  v_rank_atual := CASE v_row.delivery_status
                    WHEN 'read' THEN 4 WHEN 'delivered' THEN 3 WHEN 'sent' THEN 2
                    WHEN 'failed' THEN 1 ELSE 0 END;
  v_rank_novo := CASE p_event WHEN 'read' THEN 4 WHEN 'delivered' THEN 3 ELSE 1 END;

  -- Falha e fato proprio: nao e "estado pior", e um desfecho. Enquanto o envio
  -- ainda nao foi lido, uma falha (mesmo depois de ja entregue) precisa chegar
  -- ao consumidor — antes o rank 1 < 3 engolia justamente o ERROR do provedor.
  -- Depois de 'read' o assunto acabou; e falha repetida nao gera segundo aviso.
  IF p_event = 'failed' THEN
    IF v_row.delivery_status IN ('read', 'failed') THEN
      RETURN false;
    END IF;
  ELSIF v_rank_novo <= v_rank_atual OR v_row.delivery_status = 'failed' THEN
    RETURN false;
  END IF;

  v_novo_status := CASE p_event WHEN 'read' THEN 'read' WHEN 'delivered' THEN 'delivered' ELSE 'failed' END;

  UPDATE public.external_message_log
     SET delivery_status = v_novo_status,
         delivered_at = CASE WHEN p_event IN ('delivered', 'read') THEN COALESCE(delivered_at, v_now) ELSE delivered_at END,
         read_at      = CASE WHEN p_event = 'read' THEN COALESCE(read_at, v_now) ELSE read_at END,
         failed_at    = CASE WHEN p_event = 'failed' THEN COALESCE(failed_at, v_now) ELSE failed_at END,
         updated_at   = v_now
   WHERE id = v_row.id;

  INSERT INTO public.external_message_events (message_id, project, evento, delivery_status)
  VALUES (v_row.id, v_row.project, v_novo_status, v_novo_status)
  ON CONFLICT (message_id, evento) DO NOTHING;

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.external_message_record_receipt(text, uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.external_message_record_receipt(text, uuid, text)
  TO service_role;

COMMENT ON FUNCTION public.external_message_record_receipt(text, uuid, text) IS
  'E332: recibo do WhatsApp (delivered|read|failed) no envio externo, casado por provider_message_id + instancia. Idempotente e monotonicamente crescente: devolve true so quando aceitou a transicao; false quando nao casa com envio externo ou quando o evento e repetido/atrasado.';

-- ─────────────────────────────────────────────────────────────────────────────
-- 5) Consulta do consumidor (escopada no PROJECT de quem chama)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.external_message_status(
  p_project    text,
  p_request_id text,
  p_ref        text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_row public.external_message_log;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;
  IF nullif(btrim(coalesce(p_project, '')), '') IS NULL
     OR nullif(btrim(coalesce(p_request_id, '')), '') IS NULL THEN
    RAISE EXCEPTION 'consulta_invalida: projeto e request_id sao obrigatorios' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_row
    FROM public.external_message_log l
   WHERE l.project = btrim(p_project)
     AND l.request_id = btrim(p_request_id)
     AND (p_ref IS NULL OR l.recipient_ref = btrim(p_ref))
   ORDER BY l.created_at DESC
   LIMIT 1;
  IF v_row.id IS NULL THEN
    -- Mensagem de outro sistema responde igual a inexistente: nao revela existencia.
    RAISE EXCEPTION 'mensagem_nao_encontrada' USING ERRCODE = 'P0002';
  END IF;

  RETURN jsonb_build_object(
    'id', v_row.id,
    'request_id', v_row.request_id,
    'project', v_row.project,
    'audience', v_row.audience,
    'recipient_ref', v_row.recipient_ref,
    'status', v_row.status,
    'delivery_status', v_row.delivery_status,
    'delivered_at', v_row.delivered_at,
    'read_at', v_row.read_at,
    'failed_at', v_row.failed_at,
    'error_code', v_row.error_code,
    'created_at', v_row.created_at,
    'updated_at', v_row.updated_at
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.external_message_status(text, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.external_message_status(text, text, text)
  TO service_role;

COMMENT ON FUNCTION public.external_message_status(text, text, text) IS
  'E332: consulta do consumidor (entregue/lido/falhou) filtrada pelo PRÓPRIO projeto. Mensagem de outro projeto = mensagem_nao_encontrada (nao revela existencia).';

-- ─────────────────────────────────────────────────────────────────────────────
-- 6) Varredura: envio preso em 'sending' vira 'failed' e avisa
--    (chamada pelo cron que ja existe; nenhum envio fica eternamente pendente)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.external_message_marcar_falhas_pendentes(
  p_minutos int DEFAULT 15
) RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_corte timestamptz := statement_timestamp() - make_interval(mins => GREATEST(COALESCE(p_minutos, 15), 1));
  v_row   record;
  v_total int := 0;
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;

  FOR v_row IN
    SELECT id, project FROM public.external_message_log
     WHERE status = 'sending'
       AND delivery_status IN ('pending', 'sent')
       AND created_at < v_corte
     FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.external_message_log
       SET status = 'failed',
           delivery_status = 'failed',
           error_code = COALESCE(error_code, 'sem_confirmacao_do_provedor'),
           failed_at = COALESCE(failed_at, statement_timestamp()),
           completed_at = COALESCE(completed_at, statement_timestamp()),
           updated_at = statement_timestamp()
     WHERE id = v_row.id;
    INSERT INTO public.external_message_events (message_id, project, evento, delivery_status)
    VALUES (v_row.id, v_row.project, 'failed', 'failed')
    ON CONFLICT (message_id, evento) DO NOTHING;
    v_total := v_total + 1;
  END LOOP;

  RETURN v_total;
END;
$function$;

REVOKE ALL ON FUNCTION public.external_message_marcar_falhas_pendentes(int)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.external_message_marcar_falhas_pendentes(int)
  TO service_role;

COMMENT ON FUNCTION public.external_message_marcar_falhas_pendentes(int) IS
  'E332: envio externo parado em sending ha mais de p_minutos (padrao 15) vira failed e gera aviso. Chamada pelo cron do kit; SKIP LOCKED evita briga com envio em curso.';

-- ─────────────────────────────────────────────────────────────────────────────
-- 7) Aviso pelo kit de eventos que ja existe (outbox assinada por destino)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.external_message_events_notificar()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_row    public.external_message_log;
  v_dest   text;
  v_evento uuid;
BEGIN
  SELECT * INTO v_row FROM public.external_message_log WHERE id = NEW.message_id;

  SELECT c.destino_eventos INTO v_dest
    FROM public.external_message_consumidores c
   WHERE c.project = NEW.project AND c.ativo
   LIMIT 1;

  -- Sem destino cadastrado o consumidor so consulta; nada a publicar.
  IF v_dest IS NULL THEN
    RETURN NEW;
  END IF;

  -- Sem o kit instalado/ativo nao ha como avisar: a consulta continua valendo.
  IF to_regprocedure('public.eventos_publicar(text,text,jsonb,jsonb,text,integer)') IS NULL
     OR NOT EXISTS (SELECT 1 FROM public.evento_destinos d WHERE d.nome = v_dest AND d.ativo) THEN
    RETURN NEW;
  END IF;

  v_evento := public.eventos_publicar(
    'mensagem.externa.' || NEW.evento,
    'zapp',
    jsonb_build_object(
      'id', v_row.id,
      'request_id', v_row.request_id,
      'project', v_row.project,
      'audience', v_row.audience,
      'recipient_ref', v_row.recipient_ref,
      'delivery_status', NEW.delivery_status,
      'delivered_at', v_row.delivered_at,
      'read_at', v_row.read_at,
      'failed_at', v_row.failed_at,
      'error_code', v_row.error_code
    ),
    jsonb_build_object('external_message_id', v_row.id, 'request_id', v_row.request_id),
    'envio:' || v_row.id::text || ':' || NEW.evento,
    1
  );

  IF v_evento IS NOT NULL THEN
    UPDATE public.external_message_events SET evento_id = v_evento WHERE id = NEW.id;
  END IF;
  RETURN NEW;
EXCEPTION WHEN others THEN
  -- O aviso nunca desfaz o recibo: o estado ja gravado e a fonte da verdade e a
  -- consulta continua respondendo. A falha fica no log do banco.
  RAISE WARNING 'external_message_events_notificar: % falhou para %: %', NEW.evento, NEW.message_id, sqlerrm;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.external_message_events_notificar()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS external_message_events_notificar_trg ON public.external_message_events;
CREATE TRIGGER external_message_events_notificar_trg
  AFTER INSERT ON public.external_message_events
  FOR EACH ROW EXECUTE FUNCTION public.external_message_events_notificar();