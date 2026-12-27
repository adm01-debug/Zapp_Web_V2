-- LOTE DE BANCO 2: excluir vira arquivar.
--
-- Regra do dono (15/12/2026): "nunca excluir, no maximo soft delete". Cada parte (">>> PARTE X" /
-- "<<< PARTE X") vem de uma PR e troca uma exclusao de verdade por arquivamento, ou tira do app a
-- permissao de apagar. Um arquivo so porque o caminho oficial de aplicacao
-- (.github/workflows/db-migrate.yml) aceita uma versao pendente por vez.
-- Teste de cada parte: scripts/db-audit/parte-da-migration.sh extrai o trecho.
--
-- Nao apaga linha de nenhuma tabela. Reaplicavel (ensaiado duas vezes sobre a estrutura real).
-- Rollback: a volta completa e ensaiada fica com o coordenador. As colunas novas (deleted_at,
-- archived_at, merged_into_id e outras) ficam na volta, para nao perder o que foi arquivado.
SET LOCAL lock_timeout = '5s';

-- >>> PARTE LIXEIRA_DO_CONTATO
-- PR #4624: lixeira guarda o historico do Copiloto (cobre #4135)
-- (veio de 20261226150000_lixeira_preserva_historico_do_copiloto.sql)
-- N07 · Lixeira arquiva: mandar contato para a lixeira deixa de apagar o histórico do copiloto
--
-- CAUSA: delete_contact/delete_contacts (20261129200100 e 20261209160000) já arquivavam o
-- contato (deleted_at), mas apagavam de vez as linhas dele em 7 tabelas copilot_* (e
-- copilot_insights por cascata). Restaurar o contato devolvia a ficha sem esse histórico.
--
-- DECISÃO DO DONO (15/12/2026): "nunca excluir, no máximo soft delete". O contato vai para a
-- lixeira e tudo o que é dele fica guardado; restore_contacts devolve o contato completo.
--
-- O QUE MUDA: só saem os 7 DELETE de cada função. Assinatura, retorno, permissão
-- (can_edit_contact), mensagens de erro e grants são os vigentes em produção
-- (md5 do corpo conferido em 26/12/2026: delete_contact 66e56bc7…, delete_contacts c5e865fd…).
--
-- Rollback: reaplicar as duas funções de 20261209160000_copilot_supervisor_catalogo_optin.sql
-- (volta a apagar).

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

  RETURN v_count;
END;
$function$;

REVOKE ALL ON FUNCTION public.delete_contact(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_contacts(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_contact(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.delete_contacts(uuid[]) TO authenticated, service_role;

COMMENT ON FUNCTION public.delete_contact(uuid) IS
  'Manda o contato para a lixeira (deleted_at). Não apaga nada: o histórico do copiloto fica guardado e volta com restore_contacts.';
COMMENT ON FUNCTION public.delete_contacts(uuid[]) IS
  'Manda contatos para a lixeira em lote (deleted_at). Não apaga nada: o histórico do copiloto fica guardado e volta com restore_contacts.';

-- <<< PARTE LIXEIRA_DO_CONTATO
