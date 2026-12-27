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

-- >>> PARTE DEPARTAMENTO
-- PR #4627: excluir departamento vira desativar, com volta
-- (veio de 20261226151000_departamento_desativa_em_vez_de_apagar.sql)
-- I130/I146 · "Excluir departamento" vira "desativar"
--
-- CAUSA: public.delete_department (20261011191021) termina em DELETE FROM public.departments.
-- As FKs com ON DELETE CASCADE levam junto auditoria e convites do departamento, sem volta.
-- Regra do dono: nada se apaga, no máximo exclusão lógica.
--
-- O QUE MUDA
--   1. public.set_department_active(id, ativo): desativa e REATIVA. Só admin (is_admin), grava em
--      audit_logs e department_audit_logs, idempotente. Pessoas, conversas, convites e
--      WhatsApp do departamento ficam como estão, então reativar devolve tudo.
--   2. public.delete_department mantém assinatura, portão, recusa por uso e mudança de pessoas,
--      mas agora só marca is_active = false. Nenhum caminho do app apaga a linha
--      (o DELETE direto já é revogado de authenticated desde 20261011191021).
-- O departamento inativo já some das listas de escolha (app_bootstrap e as consultas
-- filtram is_active) e a aba Departamentos já o mostra como "Desativado".
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.set_department_active(uuid, boolean);
--   e reaplicar delete_department de 20261011191021_departments_admin.sql (volta a apagar).

CREATE OR REPLACE FUNCTION public.set_department_active(p_department_id uuid, p_active boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_name text;
  v_atual boolean;
  v_acao text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_admin(v_uid) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  IF p_active IS NULL THEN
    RAISE EXCEPTION 'invalid_active_value' USING ERRCODE = '22023';
  END IF;

  SELECT d.name, d.is_active INTO v_name, v_atual
    FROM public.departments d
   WHERE d.id = p_department_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'department_not_found' USING ERRCODE = 'P0002';
  END IF;

  -- Já está no estado pedido (duplo clique, outra aba): nada a gravar nem a auditar.
  IF v_atual IS NOT DISTINCT FROM p_active THEN
    RETURN jsonb_build_object('ok', true, 'changed', false, 'department_id', p_department_id, 'name', v_name, 'is_active', p_active);
  END IF;

  UPDATE public.departments
     SET is_active = p_active
   WHERE id = p_department_id;

  v_acao := CASE WHEN p_active THEN 'reactivate_department' ELSE 'deactivate_department' END;

  -- 'update_settings' é o verbo que o CHECK department_audit_logs_action_check já aceita.
  INSERT INTO public.department_audit_logs (department_id, action, profile_id, details)
  VALUES (p_department_id, 'update_settings', public.current_profile_id(), jsonb_build_object('department_name', v_name, 'is_active', p_active));

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (v_uid, v_acao, 'department', p_department_id, jsonb_build_object('department_name', v_name));

  RETURN jsonb_build_object('ok', true, 'changed', true, 'department_id', p_department_id, 'name', v_name, 'is_active', p_active);
END;
$function$;

REVOKE ALL ON FUNCTION public.set_department_active(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_department_active(uuid, boolean) TO authenticated, service_role;

COMMENT ON FUNCTION public.set_department_active(uuid, boolean) IS
  'Desativa ou reativa um departamento (só admin, auditado). Não apaga nem move nada.';

CREATE OR REPLACE FUNCTION public.delete_department(p_department_id uuid, p_move_to uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_department_name text;
  v_members integer := 0;
  v_conversations integer := 0;
  v_queues integer := 0;
  v_moved_members integer := 0;
  v_moved_conversations integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;

  IF NOT public.is_admin(v_uid) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  SELECT d.name INTO v_department_name
  FROM public.departments d
  WHERE d.id = p_department_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'department_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF p_move_to IS NOT NULL THEN
    IF p_move_to = p_department_id THEN
      RAISE EXCEPTION 'invalid_move_target' USING ERRCODE = '22023';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.departments d WHERE d.id = p_move_to) THEN
      RAISE EXCEPTION 'move_target_not_found' USING ERRCODE = 'P0002';
    END IF;

    -- O indice unico idx_team_conversations_dept_unique admite UMA conversa de
    -- type='department' por departamento: mover duas colidiria. Recusa antes do DML.
    IF EXISTS (
         SELECT 1 FROM public.team_conversations tc
          WHERE tc.department_id = p_department_id AND tc.type = 'department'
       )
       AND EXISTS (
         SELECT 1 FROM public.team_conversations tc
          WHERE tc.department_id = p_move_to AND tc.type = 'department'
       )
    THEN
      RAISE EXCEPTION 'move_target_already_has_department_conversation' USING ERRCODE = '22023';
    END IF;
  END IF;

  SELECT count(*) INTO v_members
  FROM public.profiles p
  WHERE p.department_id = p_department_id;

  SELECT count(*) INTO v_conversations
  FROM public.team_conversations tc
  WHERE tc.department_id = p_department_id;

  SELECT count(DISTINCT qm.queue_id) INTO v_queues
  FROM public.queue_members qm
  JOIN public.profiles p ON p.id = qm.profile_id
  WHERE p.department_id = p_department_id
    AND qm.is_active IS NOT FALSE;

  IF (v_members > 0 OR v_conversations > 0 OR v_queues > 0) AND p_move_to IS NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'department_in_use',
      'members', v_members,
      'conversations', v_conversations,
      'queues', v_queues
    );
  END IF;

  IF p_move_to IS NOT NULL THEN
    -- O gatilho update_profiles_updated_at regrava updated_at em QUALQUER UPDATE. Uma
    -- movimentacao de vinculo (quem pertence a qual departamento) nao e mudanca de conteudo
    -- do perfil, entao a data nao deve ser reescrita (recusa real de 06/10). Desliga SO esse
    -- gatilho durante o UPDATE e o religa logo depois, na MESMA transacao: erro adiante
    -- aborta tudo e o gatilho volta intacto (DDL e transacional).
    ALTER TABLE public.profiles DISABLE TRIGGER update_profiles_updated_at;
    UPDATE public.profiles
       SET department_id = p_move_to
     WHERE department_id = p_department_id;
    GET DIAGNOSTICS v_moved_members = ROW_COUNT;
    ALTER TABLE public.profiles ENABLE TRIGGER update_profiles_updated_at;

    -- Mesmo motivo para as conversas migradas.
    ALTER TABLE public.team_conversations DISABLE TRIGGER update_team_conversations_updated_at;
    UPDATE public.team_conversations
       SET department_id = p_move_to
     WHERE department_id = p_department_id;
    GET DIAGNOSTICS v_moved_conversations = ROW_COUNT;
    -- A FK de team_conversations e DEFERRABLE: o UPDATE deixa evento pendente e o
    -- ALTER ... ENABLE recusaria com "pending trigger events". Forco as checagens
    -- diferidas agora (SET CONSTRAINTS e do escopo da transacao) e religo o gatilho.
    SET CONSTRAINTS ALL IMMEDIATE;
    ALTER TABLE public.team_conversations ENABLE TRIGGER update_team_conversations_updated_at;
  END IF;

  -- Arquiva em vez de apagar: a linha, a auditoria, os convites e as conversas ficam.
  UPDATE public.departments
     SET is_active = false
   WHERE id = p_department_id;

  IF p_move_to IS NOT NULL THEN
    INSERT INTO public.department_audit_logs (department_id, action, profile_id, details)
    VALUES (
      p_move_to,
      'delete_department',
      public.current_profile_id(),
      jsonb_build_object(
        'deleted_department_id', p_department_id,
        'deleted_department_name', v_department_name,
        'moved_members', v_moved_members,
        'moved_conversations', v_moved_conversations
      )
    );
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (
    v_uid,
    'delete_department',
    'department',
    p_department_id,
    jsonb_build_object(
      'department_name', v_department_name,
      'move_to', p_move_to,
      'moved_members', v_moved_members,
      'moved_conversations', v_moved_conversations,
      'had_queue_links', v_queues
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'department_id', p_department_id,
    'name', v_department_name,
    'moved_members', v_moved_members,
    'moved_conversations', v_moved_conversations
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.delete_department(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_department(uuid, uuid) TO authenticated, service_role;

COMMENT ON FUNCTION public.delete_department(uuid, uuid) IS
  'Retira um departamento de uso, movendo pessoas e conversas quando há destino. Não apaga: marca is_active = false.';

-- <<< PARTE DEPARTAMENTO

-- >>> PARTE NOTA_DE_CONTATO
-- PR #4396: nota de contato arquivada em vez de apagada
-- (veio de 20261219200500_aud_zapp18_nota_de_contato_arquivar_em_vez_de_excluir.sql)
-- Audit ZAPP-18 (AUDITORIA-SAIDA-DE-INFORMACAO.md §2.7): a nota de contato era
-- apagada de verdade pelo autor (`DELETE FROM contact_notes`). A nota é
-- histórico de atendimento e deve sobreviver à exclusão: passa a ser ARQUIVADA
-- (`deleted_at` + `deleted_by`), some das listas e o registro fica para
-- auditoria. O banco deixa de aceitar DELETE.

-- 1) Colunas de arquivamento.
ALTER TABLE public.contact_notes
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID;

COMMENT ON COLUMN public.contact_notes.deleted_at IS
  'Quando a nota foi arquivada (exclusao logica). NULL = nota ativa.';
COMMENT ON COLUMN public.contact_notes.deleted_by IS
  'Perfil que arquivou a nota.';

-- 2) Índice das notas ativas de um contato (a leitura sempre filtra deleted_at).
CREATE INDEX IF NOT EXISTS contact_notes_ativas_idx
  ON public.contact_notes (contact_id, created_at DESC)
  WHERE deleted_at IS NULL;

-- 3) Invariantes do arquivamento: quem arquiva é o usuário logado; data e autor
--    são coerentes entre si; o arquivamento é definitivo enquanto a linha existir.
CREATE OR REPLACE FUNCTION public.contact_notes_marca_arquivamento()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL THEN
    IF auth.uid() IS NOT NULL THEN
      NEW.deleted_by := public.get_profile_id_for_user(auth.uid());
    END IF;
    IF NEW.deleted_by IS NULL THEN
      RAISE EXCEPTION 'contact note archival requires an author'
        USING ERRCODE = '23502';
    END IF;
  ELSIF NEW.deleted_at IS NULL AND OLD.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'contact note archival is final'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS contact_notes_marca_arquivamento ON public.contact_notes;
CREATE TRIGGER contact_notes_marca_arquivamento
  BEFORE UPDATE ON public.contact_notes
  FOR EACH ROW
  EXECUTE FUNCTION public.contact_notes_marca_arquivamento();

-- 4) Sem DELETE: fora a policy de exclusão e fora o privilégio do role.
DROP POLICY IF EXISTS "contact_notes_delete_policy" ON public.contact_notes;

DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT polname FROM pg_policy
    WHERE polrelid = 'public.contact_notes'::regclass AND polcmd = 'd'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.contact_notes', p.polname);
  END LOOP;
END;
$$;

REVOKE DELETE ON public.contact_notes FROM authenticated, anon;

-- Rollback (manual, decisão do dono):
--   DROP TRIGGER IF EXISTS contact_notes_marca_arquivamento ON public.contact_notes;
--   DROP FUNCTION IF EXISTS public.contact_notes_marca_arquivamento();
--   DROP INDEX IF EXISTS public.contact_notes_ativas_idx;
--   ALTER TABLE public.contact_notes DROP COLUMN IF EXISTS deleted_by, DROP COLUMN IF EXISTS deleted_at;
--   GRANT DELETE ON public.contact_notes TO authenticated;

-- <<< PARTE NOTA_DE_CONTATO

-- >>> PARTE BASE_DE_CONHECIMENTO
-- PR #4398: artigo e arquivo da base de conhecimento arquivados
-- (veio de 20261219201500_aud_zapp16_base_de_conhecimento_arquivar_em_vez_de_excluir.sql)
-- Audit ZAPP-16 (AUDITORIA-SAIDA-DE-INFORMACAO.md §2.7): excluir artigo/arquivo
-- da base de conhecimento apagava de verdade (artigo levava o arquivo por
-- cascade e o objeto do Storage). O material que treinou a IA é fonte de
-- auditoria: passa a ser ARQUIVADO (`deleted_at` + `deleted_by`), sai das listas
-- e da busca; o objeto no bucket `whatsapp-media` NÃO é removido.

-- 1) Colunas de arquivamento nos dois lados da base.
ALTER TABLE public.knowledge_base_articles
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID;

ALTER TABLE public.knowledge_base_files
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID;

COMMENT ON COLUMN public.knowledge_base_articles.deleted_at IS
  'Quando o artigo foi arquivado (exclusao logica). NULL = ativo.';
COMMENT ON COLUMN public.knowledge_base_files.deleted_at IS
  'Quando o arquivo foi arquivado (exclusao logica). NULL = ativo.';

-- 2) Índices das listas ativas.
CREATE INDEX IF NOT EXISTS knowledge_base_articles_ativos_idx
  ON public.knowledge_base_articles (updated_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS knowledge_base_files_ativos_idx
  ON public.knowledge_base_files (created_at DESC)
  WHERE deleted_at IS NULL;

-- 3) Invariantes do arquivamento (mesmo padrão da nota de contato e da conexão
--    de WhatsApp): autor = usuário logado, coerência entre data e autor,
--    arquivamento definitivo.
CREATE OR REPLACE FUNCTION public.knowledge_base_marca_arquivamento()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL THEN
    IF TG_TABLE_NAME = 'knowledge_base_articles' THEN
      -- Artigo arquivado não pode continuar publicado para a IA.
      NEW.is_published := false;
    END IF;
    IF auth.uid() IS NOT NULL THEN
      NEW.deleted_by := public.get_profile_id_for_user(auth.uid());
    END IF;
    IF NEW.deleted_by IS NULL THEN
      RAISE EXCEPTION 'knowledge base archival requires an author'
        USING ERRCODE = '23502';
    END IF;
  ELSIF NEW.deleted_at IS NULL AND OLD.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'knowledge base archival is final'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS knowledge_base_articles_marca_arquivamento ON public.knowledge_base_articles;
CREATE TRIGGER knowledge_base_articles_marca_arquivamento
  BEFORE UPDATE ON public.knowledge_base_articles
  FOR EACH ROW
  EXECUTE FUNCTION public.knowledge_base_marca_arquivamento();

DROP TRIGGER IF EXISTS knowledge_base_files_marca_arquivamento ON public.knowledge_base_files;
CREATE TRIGGER knowledge_base_files_marca_arquivamento
  BEFORE UPDATE ON public.knowledge_base_files
  FOR EACH ROW
  EXECUTE FUNCTION public.knowledge_base_marca_arquivamento();

-- 4) Sem DELETE nas duas tabelas: fora as policies e fora o privilégio.
DO $$
DECLARE p record; t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['knowledge_base_articles', 'knowledge_base_files'] LOOP
    FOR p IN
      SELECT polname FROM pg_policy
      WHERE polrelid = format('public.%I', t)::regclass AND polcmd = 'd'
    LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', p.polname, t);
    END LOOP;
    EXECUTE format('REVOKE DELETE ON public.%I FROM authenticated, anon', t);
  END LOOP;
END;
$$;

-- Rollback (manual, decisão do dono):
--   DROP TRIGGER IF EXISTS knowledge_base_articles_marca_arquivamento ON public.knowledge_base_articles;
--   DROP TRIGGER IF EXISTS knowledge_base_files_marca_arquivamento ON public.knowledge_base_files;
--   DROP FUNCTION IF EXISTS public.knowledge_base_marca_arquivamento();
--   DROP INDEX IF EXISTS public.knowledge_base_articles_ativos_idx;
--   DROP INDEX IF EXISTS public.knowledge_base_files_ativos_idx;
--   ALTER TABLE public.knowledge_base_articles DROP COLUMN IF EXISTS deleted_by, DROP COLUMN IF EXISTS deleted_at;
--   ALTER TABLE public.knowledge_base_files DROP COLUMN IF EXISTS deleted_by, DROP COLUMN IF EXISTS deleted_at;

-- <<< PARTE BASE_DE_CONHECIMENTO

-- >>> PARTE CONEXAO_WHATSAPP
-- PR #4402: conexao de WhatsApp desativada em vez de excluida
-- (veio de 20261219193000_aud_zapp15_conexao_whatsapp_desativar_em_vez_de_excluir.sql)
-- ZAPP-15 (auditoria de saida de informacao, secao 2.7)
-- Excluir conexao de WhatsApp apagava a linha de public.whatsapp_connections e,
-- por ON DELETE CASCADE, levava junto regras de carteira (client_wallet_rules),
-- grupos, horarios, mensagens de ausencia, reputacao do numero e logs de saude.
-- Ordem vigente: nada de historia some -- a conexao e desativada e arquivada.
--
-- Rollback (SQL executavel, na ordem):
--   DROP TRIGGER IF EXISTS whatsapp_connections_marca_remocao ON public.whatsapp_connections;
--   DROP FUNCTION IF EXISTS public.whatsapp_connections_marca_remocao();
--   DROP INDEX IF EXISTS public.whatsapp_connections_ativas_idx;
--   ALTER TABLE public.whatsapp_connections DROP COLUMN IF EXISTS removed_at;
--   ALTER TABLE public.whatsapp_connections DROP COLUMN IF EXISTS removed_by;
--   ALTER TABLE public.whatsapp_connections DROP COLUMN IF EXISTS removed_reason;
--   GRANT DELETE ON public.whatsapp_connections TO authenticated;
--   CREATE POLICY "Admins can delete connections" ON public.whatsapp_connections
--     FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

ALTER TABLE public.whatsapp_connections
  ADD COLUMN IF NOT EXISTS removed_at timestamptz DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS removed_by uuid DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS removed_reason text DEFAULT NULL;

COMMENT ON COLUMN public.whatsapp_connections.removed_at IS
  'ZAPP-15: quando a conexao foi desativada (arquivada). NULL = conexao viva. A linha nunca e apagada.';
COMMENT ON COLUMN public.whatsapp_connections.removed_by IS
  'ZAPP-15: quem desativou a conexao (auth.uid(), preenchido pelo trigger).';
COMMENT ON COLUMN public.whatsapp_connections.removed_reason IS
  'ZAPP-15: motivo livre do arquivamento, quando informado.';

-- Listagem normal le so as conexoes vivas.
CREATE INDEX IF NOT EXISTS whatsapp_connections_ativas_idx
  ON public.whatsapp_connections (created_at DESC)
  WHERE removed_at IS NULL;

-- Desativar = remover das listas e nunca mais usar para envio. O trigger garante
-- as invariantes mesmo se o cliente mandar so `removed_at`.
CREATE OR REPLACE FUNCTION public.whatsapp_connections_marca_remocao()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NEW.removed_at IS NOT NULL AND OLD.removed_at IS NULL THEN
    NEW.removed_by := COALESCE(NEW.removed_by, auth.uid());
    NEW.status := 'disconnected';
    NEW.qr_code := NULL;
    NEW.is_default := false;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS whatsapp_connections_marca_remocao ON public.whatsapp_connections;
CREATE TRIGGER whatsapp_connections_marca_remocao
  BEFORE UPDATE ON public.whatsapp_connections
  FOR EACH ROW EXECUTE FUNCTION public.whatsapp_connections_marca_remocao();

-- Sem DELETE: as policies criadas em 20260319134839 e endurecidas em
-- 20261126011000 continuam DROPADAS e o privilegio tambem sai (RLS nao e a
-- unica porta). As policies sao recriadas APENAS para dizer `false`: enquanto
-- uma policy puder permitir DELETE, um GRANT futuro (ou um reset que reaplique
-- 20260319134839) reabre a exclusao fisica. Com `USING (false)` e sem o
-- privilegio, nada apaga a linha — e o DELETE sem policy nenhuma nao fica como
-- "porta aberta" caso o RLS de outro ambiente esteja desligado.
DROP POLICY IF EXISTS "Admins can delete connections" ON public.whatsapp_connections;
DROP POLICY IF EXISTS "Supervisors can delete connections" ON public.whatsapp_connections;
REVOKE DELETE ON public.whatsapp_connections FROM authenticated;
REVOKE DELETE ON public.whatsapp_connections FROM anon;
CREATE POLICY "Admins can delete connections"
  ON public.whatsapp_connections FOR DELETE TO authenticated
  USING (false);
CREATE POLICY "Supervisors can delete connections"
  ON public.whatsapp_connections FOR DELETE TO authenticated
  USING (false);

-- <<< PARTE CONEXAO_WHATSAPP

-- >>> PARTE MIDIA
-- PR #4399: figurinha, audio e emoji arquivados em vez de apagados
-- (veio de 20261215160000_aud_zapp14_midia_arquiva_nao_apaga.sql)
-- ZAPP-14 (auditoria de saida de informacao, item MEDIA): a biblioteca de midia
-- (figurinhas, audios, emojis) tinha exclusao em massa que apagava a linha e o arquivo
-- do bucket, sem trilha e sem volta. Nenhuma midia some: o item passa a ser ARQUIVADO
-- (sai do catalogo e do seletor, o arquivo fica no bucket) e a remocao real fica restrita
-- a service_role.
--
-- Idempotente e retrocompativel. Reversao:
--   ALTER TABLE public.stickers      DROP COLUMN IF EXISTS archived_at, DROP COLUMN IF EXISTS archived_by;
--   ALTER TABLE public.audio_memes   DROP COLUMN IF EXISTS archived_at, DROP COLUMN IF EXISTS archived_by;
--   ALTER TABLE public.custom_emojis DROP COLUMN IF EXISTS archived_at, DROP COLUMN IF EXISTS archived_by;
--   (e recriar as policies de DELETE originais:
--     stickers "Authenticated users can delete stickers" e "Users can delete own stickers",
--     audio_memes "Users can delete own audio memes",
--     custom_emojis "Authenticated users can delete custom emojis")

DO $mig$
DECLARE
  t text;
  pol text;
BEGIN
  FOREACH t IN ARRAY ARRAY['stickers', 'audio_memes', 'custom_emojis'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = t AND column_name = 'archived_at'
    ) THEN
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN archived_at timestamptz, ADD COLUMN archived_by uuid', t);
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = t AND column_name = 'archived_by'
    ) THEN
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN archived_by uuid', t);
    END IF;

    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_%I_archived_at ON public.%I (archived_at)', t, t);

    -- Tira toda politica de DELETE de quem usa o app, seja qual for o nome, e a permissao.
    FOR pol IN
      SELECT policyname FROM pg_policies
       WHERE schemaname = 'public' AND tablename = t AND cmd = 'DELETE' AND roles <> '{service_role}'
    LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', pol, t);
    END LOOP;
    EXECUTE format('REVOKE DELETE ON public.%I FROM anon, authenticated', t);

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_delete_service_only', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE TO service_role USING (true)',
      t || '_delete_service_only', t);
  END LOOP;
END
$mig$;

COMMENT ON COLUMN public.stickers.archived_at IS 'Quando a figurinha foi arquivada; arquivada sai do catalogo e o arquivo fica no bucket (ZAPP-14).';
COMMENT ON COLUMN public.audio_memes.archived_at IS 'Quando o audio foi arquivado; arquivado sai do catalogo e o arquivo fica no bucket (ZAPP-14).';
COMMENT ON COLUMN public.custom_emojis.archived_at IS 'Quando o emoji foi arquivado; arquivado sai do catalogo e o arquivo fica no bucket (ZAPP-14).';

-- Uma unica funcao para as tres tabelas. Quem pode: quem enviou o item ou admin/supervisor, a mesma
-- regra que valia para excluir (a versao original da PR deixava qualquer pessoa logada arquivar).
CREATE OR REPLACE FUNCTION public.archive_media_item(p_table text, p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $f$
DECLARE
  v_rows integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  IF p_table NOT IN ('stickers', 'audio_memes', 'custom_emojis') THEN
    RAISE EXCEPTION 'tabela_invalida';
  END IF;

  EXECUTE format(
    'UPDATE public.%I
        SET archived_at = COALESCE(archived_at, now()), archived_by = COALESCE(archived_by, $2)
      WHERE id = $1 AND (uploaded_by::text = $2::text OR public.is_admin_or_supervisor($2))',
    p_table) USING p_id, auth.uid();
  GET DIAGNOSTICS v_rows = ROW_COUNT;

  IF v_rows = 0 THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (auth.uid(), 'archive', p_table, p_id, jsonb_build_object('table', p_table));
END;
$f$;

REVOKE ALL ON FUNCTION public.archive_media_item(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.archive_media_item(text, uuid) TO authenticated;

-- O chat interno lista os audios meme por esta RPC: ela precisa esconder o que foi
-- arquivado, senao o item "excluido" voltaria no proximo load.
CREATE OR REPLACE FUNCTION public.fn_list_audio_memes_for_user(p_category text DEFAULT NULL::text, p_only_favs boolean DEFAULT false, p_search text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, name text, audio_url text, category text, duration_seconds numeric, use_count integer, is_favorite boolean, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT
    m.id,
    m.name,
    m.audio_url,
    m.category,
    m.duration_seconds,
    m.use_count,
    (f.id IS NOT NULL) AS is_favorite,
    m.created_at
  FROM public.audio_memes m
  LEFT JOIN public.audio_meme_favorites f
    ON f.meme_id = m.id AND f.user_id = auth.uid()
  WHERE auth.uid() IS NOT NULL
    AND m.archived_at IS NULL
    AND (p_category IS NULL OR m.category = p_category)
    AND (NOT p_only_favs OR f.id IS NOT NULL)
    AND (
      p_search IS NULL
      OR p_search = ''
      OR m.name ILIKE '%' || p_search || '%'
      OR m.category ILIKE '%' || p_search || '%'
    )
  ORDER BY (f.id IS NOT NULL) DESC, m.use_count DESC, m.name ASC
  LIMIT 1000;
$function$;

GRANT EXECUTE ON FUNCTION public.fn_list_audio_memes_for_user(text, boolean, text) TO authenticated;

-- <<< PARTE MIDIA
