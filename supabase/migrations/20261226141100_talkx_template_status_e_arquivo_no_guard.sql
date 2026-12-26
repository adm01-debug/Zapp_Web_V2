-- Talk X: aprovar, devolver, enviar para revisao e arquivar template voltam a funcionar.
--
-- Causa: guard_talkx_template_update() so libera UPDATE com snapshot na mesma
-- instrucao ou incremento de use_count. talkx_set_template_status (X090) nao
-- grava snapshot, e a X096 (20261206090000) recriou o gatilho sem o ramo de
-- archived_at da 20261126213000. As RPCs levantavam 42501
-- talkx_template_update_requires_authorized_rpc.
--
-- Correcao: um ramo novo, antes dos de snapshot, libera a mudanca que toca
-- SOMENTE status/approved_by/approved_at/rejection_reason/archived_at e SOMENTE
-- quando quem executa e o dono da tabela, isto e, dentro das RPCs SECURITY
-- DEFINER, que conferem o papel. UPDATE direto do cliente (authenticated/anon)
-- continua barrado; os demais ramos ficam iguais aos da X096. O mesmo ramo
-- cobre o ON DELETE SET NULL de approved_by (a acao referencial roda como o dono
-- da tabela).
--
-- Rollback: reaplicar o CREATE OR REPLACE FUNCTION public.guard_talkx_template_update()
-- da secao 1 de 20261206090000_x096_interactive_no_template.sql.

CREATE OR REPLACE FUNCTION public.guard_talkx_template_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_state_columns constant text[] :=
    ARRAY['status', 'approved_by', 'approved_at', 'rejection_reason', 'archived_at'];
BEGIN
  IF current_user = 'service_role'::name THEN
    RETURN NEW;
  END IF;

  IF current_user = (
       SELECT pg_get_userbyid(relation.relowner)
       FROM pg_catalog.pg_class AS relation
       WHERE relation.oid = TG_RELID
     )
     AND (to_jsonb(NEW) - v_state_columns) = (to_jsonb(OLD) - v_state_columns) THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS NOT DISTINCT FROM OLD.id
     AND NEW.name IS NOT DISTINCT FROM OLD.name
     AND NEW.description IS NOT DISTINCT FROM OLD.description
     AND NEW.category IS NOT DISTINCT FROM OLD.category
     AND NEW.content IS NOT DISTINCT FROM OLD.content
     AND NEW.media_url IS NOT DISTINCT FROM OLD.media_url
     AND NEW.media_type IS NOT DISTINCT FROM OLD.media_type
     AND NEW.tags IS NOT DISTINCT FROM OLD.tags
     AND NEW.status IS NOT DISTINCT FROM OLD.status
     AND NEW.custom_variables IS NOT DISTINCT FROM OLD.custom_variables
     AND NEW.interactive IS NOT DISTINCT FROM OLD.interactive
     AND NEW.created_by IS NOT DISTINCT FROM OLD.created_by
     AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at
     AND NEW.updated_at IS NOT DISTINCT FROM OLD.updated_at
     AND NEW.use_count = OLD.use_count + 1 THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS NOT DISTINCT FROM OLD.id
     AND NEW.created_by IS NOT DISTINCT FROM OLD.created_by
     AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at
     AND NEW.use_count IS NOT DISTINCT FROM OLD.use_count
     AND EXISTS (
    SELECT 1
    FROM public.talkx_template_versions AS history
    WHERE history.template_id = OLD.id
      AND history.created_at = statement_timestamp()
      AND history.saved_by = public.get_profile_id_for_user(auth.uid())
      AND history.name IS NOT DISTINCT FROM OLD.name
      AND history.description IS NOT DISTINCT FROM OLD.description
      AND history.category IS NOT DISTINCT FROM OLD.category
      AND history.content IS NOT DISTINCT FROM OLD.content
      AND history.media_url IS NOT DISTINCT FROM OLD.media_url
      AND history.media_type IS NOT DISTINCT FROM OLD.media_type
      AND history.tags IS NOT DISTINCT FROM OLD.tags
      AND history.status IS NOT DISTINCT FROM OLD.status
      AND history.custom_variables IS NOT DISTINCT FROM OLD.custom_variables
     ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'talkx_template_update_requires_authorized_rpc'
    USING ERRCODE = '42501';
END;
$function$;

REVOKE ALL ON FUNCTION public.guard_talkx_template_update()
  FROM PUBLIC, anon, authenticated;
