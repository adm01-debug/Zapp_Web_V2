-- 20261205184000_x036_vinculo_em_lote_crm
--
-- X036 (P1) ? vinculo em lote ZAPP -> CRM 360 COM TRILHA.
-- Estado medido em producao (tnnnlkbymytvtqngbbqh, 05/12/2026):
--   * public.crm_contact_links existe e esta VAZIA (0 linhas): ninguem nunca foi vinculado;
--   * a unica via de escrita e `upsert_crm_contact_link_guarded`, chamada pela edge
--     `crm-integration` SO ao processar a outbox de interacao (processOutbox) ? contato que
--     nunca trocou mensagem nunca e vinculado, e o publico "clientes do CRM" nao se resolve;
--   * nenhuma tabela de trilha de falha existe (o criterio de aceite pede talkx_crm_link_issues).
--
-- O que esta migration cria:
--   1. public.talkx_crm_link_issues ? trilha POR CONTATO do resultado do lote
--      (estado: linked / no_match / conflict / invalid_phone / no_phone, mais detail),
--      com indice por estado e RLS: admin/supervisor leem, ninguem escreve pelo cliente.
--   2. public.talkx_run_crm_link_batch(p_limit integer DEFAULT 100) ? seleciona contatos
--      SEM vinculo, devolve a fila (id + telefone normalizado) e grava as falhas ja
--      conhecidas da rodada anterior. A chamada ao CRM NAO acontece aqui: o banco nao tem
--      acesso ao CRM externo (sem postgres_fdw/dblink) ? quem fala com o CRM e a edge
--      `crm-integration`, que depois chama talkx_record_crm_link_batch_result.
--   3. public.talkx_record_crm_link_batch_result(p_rows jsonb) ? grava o resultado do lote
--      (vinculo pela RPC guardada, ou falha na trilha) e devolve os contadores.
--
-- Idempotencia: contato que ja tem vinculo sai da fila; `talkx_crm_link_issues` e UNICO por
--   contato (upsert), entao reexecutar so atualiza a trilha.
--
-- Seguranca: SECURITY DEFINER com search_path fixo; EXECUTE so para service_role.
--   A leitura da trilha passa por RLS (admin/supervisor).
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.talkx_record_crm_link_batch_result(jsonb);
--   DROP FUNCTION IF EXISTS public.talkx_run_crm_link_batch(integer);
--   DROP TABLE IF EXISTS public.talkx_crm_link_issues;

-- ---------------------------------------------------------------------------
-- 1. Trilha de falhas
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.talkx_crm_link_issues (
  contact_id        uuid PRIMARY KEY REFERENCES public.contacts(id) ON DELETE CASCADE,
  status            text NOT NULL
                    CHECK (status IN ('no_phone','invalid_phone','no_match','conflict','error')),
  external_contact_id text,
  detail            text,
  attempts          integer NOT NULL DEFAULT 1,
  first_seen_at     timestamptz NOT NULL DEFAULT now(),
  last_seen_at      timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.talkx_crm_link_issues IS
  'X036: trilha por contato do vinculo em lote ZAPP -> CRM 360 (status + motivo + data).';

CREATE INDEX IF NOT EXISTS idx_talkx_crm_link_issues_status
  ON public.talkx_crm_link_issues (status, last_seen_at DESC);

ALTER TABLE public.talkx_crm_link_issues ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins and supervisors read crm link issues" ON public.talkx_crm_link_issues;
CREATE POLICY "Admins and supervisors read crm link issues"
  ON public.talkx_crm_link_issues
  FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role)
      OR public.has_role(auth.uid(), 'supervisor'::public.app_role));

REVOKE ALL ON TABLE public.talkx_crm_link_issues FROM anon;
REVOKE ALL ON TABLE public.talkx_crm_link_issues FROM authenticated;
GRANT SELECT ON TABLE public.talkx_crm_link_issues TO authenticated;
GRANT ALL ON TABLE public.talkx_crm_link_issues TO service_role;

-- ---------------------------------------------------------------------------
-- 2. Fila do lote: contatos sem vinculo, mais recentes primeiro
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.talkx_run_crm_link_batch(p_limit integer DEFAULT 100)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_rows jsonb;
BEGIN
  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 500 THEN
    RAISE EXCEPTION 'talkx_crm_link_limit_invalid' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'contact_id',        fila.id,
           'normalized_phone',  fila.phone_digits,
           'phone',             fila.phone
         ) ORDER BY fila.created_at DESC), '[]'::jsonb)
    INTO v_rows
    FROM (
      SELECT c.id,
             c.phone,
             regexp_replace(COALESCE(c.phone, ''), '[^0-9]', '', 'g') AS phone_digits,
             c.created_at
        FROM public.contacts c
       WHERE NOT EXISTS (
               SELECT 1 FROM public.crm_contact_links l WHERE l.zapp_contact_id = c.id
             )
       ORDER BY c.created_at DESC
       LIMIT p_limit
    ) fila;

  RETURN jsonb_build_object('queued', jsonb_array_length(v_rows), 'rows', v_rows);
END;
$function$;

COMMENT ON FUNCTION public.talkx_run_crm_link_batch(integer) IS
  'X036: devolve a fila de contatos ainda sem vinculo com o CRM 360 (a edge crm-integration resolve e grava).';

REVOKE ALL ON FUNCTION public.talkx_run_crm_link_batch(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.talkx_run_crm_link_batch(integer) TO service_role;

-- ---------------------------------------------------------------------------
-- 3. Gravacao do resultado do lote (vinculo ou falha na trilha)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.talkx_record_crm_link_batch_result(p_rows jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_row      jsonb;
  v_contact  uuid;
  v_status   text;
  v_external text;
  v_phone    text;
  v_detail   text;
  v_linked   integer := 0;
  v_issues   integer := 0;
BEGIN
  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' THEN
    RAISE EXCEPTION 'talkx_crm_link_rows_invalid' USING ERRCODE = '22023';
  END IF;

  FOR v_row IN SELECT * FROM jsonb_array_elements(p_rows) LOOP
    v_contact := NULLIF(v_row ->> 'contact_id', '')::uuid;
    v_status  := NULLIF(v_row ->> 'status', '');
    v_detail  := NULL;
    IF v_contact IS NULL OR v_status IS NULL THEN
      RAISE EXCEPTION 'talkx_crm_link_row_invalid' USING ERRCODE = '22023';
    END IF;
    IF v_status NOT IN ('linked','no_phone','invalid_phone','no_match','conflict','error') THEN
      RAISE EXCEPTION 'talkx_crm_link_status_invalid' USING ERRCODE = '22023';
    END IF;

    IF v_status = 'linked' THEN
      v_external := NULLIF(v_row ->> 'external_contact_id', '');
      v_phone    := NULLIF(v_row ->> 'normalized_phone', '');
      IF v_external IS NULL OR v_phone IS NULL THEN
        RAISE EXCEPTION 'talkx_crm_link_row_invalid' USING ERRCODE = '22023';
      END IF;
      -- A escrita passa pela RPC guardada (mesma via da edge/outbox): valida formato,
      -- exige service_role e barra conflito de identidade. Conflito NAO pode derrubar o
      -- lote: a linha vira falha na trilha e as demais seguem.
      BEGIN
        PERFORM public.upsert_crm_contact_link_guarded(
          v_contact,
          v_external,
          NULLIF(v_row ->> 'external_company_id', ''),
          v_phone
        );
      EXCEPTION
        WHEN unique_violation THEN
          v_status := 'conflict';
          v_detail := 'identidade do CRM ja vinculada a outro contato';
        WHEN invalid_parameter_value THEN
          v_status := 'invalid_phone';
          v_detail := 'telefone/identidade recusados pela validacao do vinculo';
      END;

      IF v_status = 'linked' THEN
        DELETE FROM public.talkx_crm_link_issues WHERE contact_id = v_contact;
        v_linked := v_linked + 1;
      END IF;
    END IF;

    IF v_status <> 'linked' THEN
      -- Detalhe informado pela edge; quando o vinculo foi recusado aqui, o motivo e o
      -- desta funcao (v_detail ja preenchido no EXCEPTION).
      v_detail := COALESCE(v_detail, LEFT(COALESCE(v_row ->> 'detail', ''), 500));
      INSERT INTO public.talkx_crm_link_issues
        (contact_id, status, external_contact_id, detail, attempts, first_seen_at, last_seen_at)
      VALUES
        (v_contact, v_status, NULLIF(v_row ->> 'external_contact_id', ''), NULLIF(v_detail, ''), 1, now(), now())
      ON CONFLICT (contact_id) DO UPDATE SET
        status              = EXCLUDED.status,
        external_contact_id = COALESCE(EXCLUDED.external_contact_id, public.talkx_crm_link_issues.external_contact_id),
        detail              = EXCLUDED.detail,
        attempts            = public.talkx_crm_link_issues.attempts + 1,
        last_seen_at        = now();
      v_issues := v_issues + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('received', jsonb_array_length(p_rows),
                            'linked', v_linked, 'issues', v_issues);
END;
$function$;

COMMENT ON FUNCTION public.talkx_record_crm_link_batch_result(jsonb) IS
  'X036: grava o resultado do lote de vinculo ZAPP -> CRM 360 (vinculo pela RPC guardada, falha na trilha).';

REVOKE ALL ON FUNCTION public.talkx_record_crm_link_batch_result(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.talkx_record_crm_link_batch_result(jsonb) TO service_role;
