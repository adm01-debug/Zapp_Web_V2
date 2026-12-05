-- CV-115 (auditoria docs/audits/funcionalidades-pendentes-2026-11-28/12-planos-novos-produto.md):
-- "Base legal e retencao (LGPD)" — copilot_sessions/copilot_feedback/copilot_help_requests/
-- copilot_outcomes.contact_id nao tinham FK para contacts. Excluir um contato (sempre
-- soft-delete: delete_contact/delete_contacts so fazem UPDATE contacts SET deleted_at = now())
-- nunca apagava os dados do Copiloto RADAR daquele contato: nenhum DELETE real dispara, porque
-- nao ha DELETE real em contacts para um ON DELETE CASCADE acionar.
--
-- Confirmado por SQL direto em producao (SUPABASE - ZAPP WEB V2 - MCP, somente leitura) antes
-- desta migration:
--   1. public.delete_contact(uuid) e public.delete_contacts(uuid[]) sao SECURITY DEFINER e so
--      fazem "UPDATE public.contacts SET deleted_at = now() WHERE ...". Nenhum DELETE real.
--   2. 4 tabelas tem contact_id uuid referenciando contacts SEM FK declarada: copilot_sessions,
--      copilot_feedback, copilot_help_requests, copilot_outcomes (confirmado de novo nesta
--      tarefa com a mesma query de schema, LIKE 'copilot_%' — nenhuma quinta tabela encontrada).
--   3. copilot_insights.session_id JA tem FK para copilot_sessions.id ON DELETE CASCADE: apagar
--      a sessao de copilot_sessions ja leva os insights daquela sessao.
--
-- O QUE ESTA MIGRATION FAZ (CREATE OR REPLACE, sem DROP, sem mudar assinatura/contrato/
-- permissao): depois do UPDATE que marca deleted_at, NA MESMA funcao (mesma transacao
-- implicita do plpgsql, mesma chamada de delete_contact/delete_contacts), apaga de verdade as
-- linhas de copilot_sessions/copilot_feedback/copilot_help_requests/copilot_outcomes daquele(s)
-- contact_id. Apagar copilot_sessions ja leva copilot_insights pela cascade existente (item 3).
-- A logica de quem pode excluir (can_edit_contact, auth.uid(), mensagens de erro) e o contrato
-- de retorno (uuid / integer) ficam EXATAMENTE como estavam — so foram adicionados os 4 DELETE
-- depois da confirmacao de que o contato (ou lote) foi mesmo soft-deletado.
--
-- delete_contacts precisava capturar os ids REALMENTE afetados pelo UPDATE (nao os p_ids
-- recebidos: alguns podem ser negados por permissao ou ja estar excluidos) — por isso o UPDATE
-- foi envolvido numa CTE com RETURNING, mantendo o mesmo WHERE/predicado de permissao de antes.
--
-- Rollback: reaplicar as versoes anteriores destas duas funcoes —
--   supabase/migrations/20260929810000_contacts_can_edit_contact_hoisted_params.sql
--   (delete_contact) e
--   supabase/migrations/20260929820000_contacts_can_delete_contacts_hoisted_params.sql
--   (delete_contacts) — com CREATE OR REPLACE FUNCTION.

CREATE OR REPLACE FUNCTION public.delete_contact(p_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ DECLARE v_id uuid; BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  UPDATE public.contacts c
     SET deleted_at = now()
   WHERE c.id = p_id
     AND c.deleted_at IS NULL
     AND public.can_edit_contact(c.assigned_to, c.queue_id,
              (SELECT array_agg(v) FROM public.get_visible_agent_ids(auth.uid()) v),
              (SELECT public.get_profile_id_for_user(auth.uid())),
              (SELECT public.is_admin_or_supervisor(auth.uid())))
  RETURNING c.id INTO v_id;

  IF v_id IS NULL THEN
    RAISE EXCEPTION 'Contato nao encontrado ou sem permissao para excluir.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- CV-115: dados do Copiloto RADAR do contato excluido saem na mesma chamada.
  -- copilot_sessions leva copilot_insights pela FK ON DELETE CASCADE ja existente.
  DELETE FROM public.copilot_sessions WHERE contact_id = v_id;
  DELETE FROM public.copilot_feedback WHERE contact_id = v_id;
  DELETE FROM public.copilot_help_requests WHERE contact_id = v_id;
  DELETE FROM public.copilot_outcomes WHERE contact_id = v_id;

  RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.delete_contacts(p_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ DECLARE v_count integer; v_ids uuid[]; BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_ids IS NULL OR array_length(p_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  WITH excluidos AS (
    UPDATE public.contacts c
       SET deleted_at = now()
     WHERE c.id = ANY(p_ids)
       AND c.deleted_at IS NULL
       AND public.can_edit_contact(c.assigned_to, c.queue_id,
                (SELECT array_agg(v) FROM public.get_visible_agent_ids(auth.uid()) v),
                (SELECT public.get_profile_id_for_user(auth.uid())),
                (SELECT public.is_admin_or_supervisor(auth.uid())))
    RETURNING c.id
  )
  SELECT array_agg(id), count(*) INTO v_ids, v_count FROM excluidos;

  v_count := coalesce(v_count, 0);

  IF v_count = 0 THEN
    RAISE EXCEPTION 'Nenhum contato excluido: sem permissao ou ja excluido.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- CV-115: dados do Copiloto RADAR dos contatos de fato excluidos (v_ids), nao de todo p_ids.
  DELETE FROM public.copilot_sessions WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_feedback WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_help_requests WHERE contact_id = ANY(v_ids);
  DELETE FROM public.copilot_outcomes WHERE contact_id = ANY(v_ids);

  RETURN v_count;
END;
$function$;
