-- Excluir vira arquivar, e aviso dos sistemas no chat interno: duas entregas ja conferidas, numa migration so.
-- Cada trecho entre ">>> PARTE" e "<<< PARTE" e igual, byte a byte, ao arquivo conferido, com o sha256 dele.
-- Vao juntas porque cada aplicacao no banco pede uma aprovacao, e nesta ordem: o aviso usa as colunas de grupo
-- arquivado e regrava as duas contagens do chat interno a partir do texto da primeira.
-- O lock_timeout da primeira (SET LOCAL) vale ate o fim da transacao, para as duas.

-- >>> PARTE LOTE_NADA_SE_APAGA | 20261227110000_lote_nada_se_apaga.sql | sha256 57c36badd0b4b4a5186f70d12ec966c221c1cbb1b4fc7ab2c5e63ae6a1889b43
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
  ELSIF OLD.deleted_at IS NOT NULL THEN
    -- Nota arquivada fica como estava: nem volta, nem muda de texto, autor ou marca.
    IF NEW.deleted_at IS NULL
       OR NEW.content IS DISTINCT FROM OLD.content
       OR NEW.author_id IS DISTINCT FROM OLD.author_id THEN
      RAISE EXCEPTION 'contact note archival is final'
        USING ERRCODE = '23514';
    END IF;
    NEW.deleted_at := OLD.deleted_at;
    NEW.deleted_by := OLD.deleted_by;
  ELSE
    NEW.deleted_by := NULL;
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

-- Ajuste do lote: funcao de gatilho nao e chamada por ninguem (exigencia de check-secdef-public-execute).
REVOKE ALL ON FUNCTION public.contact_notes_marca_arquivamento() FROM PUBLIC, anon, authenticated;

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

-- Ajuste do lote: funcao de gatilho nao e chamada por ninguem (exigencia de check-secdef-public-execute).
REVOKE ALL ON FUNCTION public.knowledge_base_marca_arquivamento() FROM PUBLIC, anon, authenticated;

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
  IF NEW.removed_at IS NOT NULL THEN
    IF OLD.removed_at IS NULL THEN
      NEW.removed_by := COALESCE(NEW.removed_by, auth.uid());
    END IF;
    -- Enquanto estiver removida, nada a religa: nem a tela, nem o aviso do provedor
    -- (service_role). Sem status 'connected' ela tambem nao envia.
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

-- O servidor tambem apagava a linha (evolution-api, ao excluir a instancia). Qualquer DELETE vira
-- remocao: a linha fica, com regras de carteira, horarios e historico.
CREATE OR REPLACE FUNCTION public.whatsapp_connections_remove_sem_apagar()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  UPDATE public.whatsapp_connections
     SET removed_at = now(),
         removed_reason = COALESCE(removed_reason, 'excluida pelo servidor')
   WHERE id = OLD.id
     AND removed_at IS NULL;
  RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.whatsapp_connections_remove_sem_apagar() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS whatsapp_connections_remove_sem_apagar ON public.whatsapp_connections;
CREATE TRIGGER whatsapp_connections_remove_sem_apagar
  BEFORE DELETE ON public.whatsapp_connections
  FOR EACH ROW EXECUTE FUNCTION public.whatsapp_connections_remove_sem_apagar();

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

-- Ajuste do lote: funcao de gatilho nao e chamada por ninguem (exigencia de check-secdef-public-execute).
REVOKE ALL ON FUNCTION public.whatsapp_connections_marca_remocao() FROM PUBLIC, anon, authenticated;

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
-- archive_media_item: quem pode e quem enviou o item ou admin/supervisor (a
-- mesma regra que valia para excluir). A lote2i (20261231151000) tambem cria
-- esta funcao; aqui a versao e a restritiva com SET search_path = public, pg_temp
-- e archived_by, e a lote2i fica com a substituicao no fim.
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

-- As funcoes que ja existiam seguem fechadas a visitante, como em producao.
REVOKE ALL ON FUNCTION public.fn_list_audio_memes_for_user(text, boolean, text)
  FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.fn_list_audio_memes_for_user(text, boolean, text)
  TO authenticated, service_role;

-- <<< PARTE MIDIA

-- >>> PARTE CHAT_INTERNO
-- PRs #4404, #4473, #4489 e #4248: mensagem e grupo do chat interno
-- Chat interno: mensagem e grupo saem da tela sem sair do banco.
--
-- Hoje "excluir mensagem" e "excluir grupo" apagam a linha (o grupo leva por cascata as mensagens
-- de todos), e sair ou ser removido do ultimo lugar do grupo apaga o grupo inteiro. Regra do dono
-- (15/12/2026): "nunca excluir, no maximo soft delete".
--
-- Junta as PRs #4404 (mensagem), #4473, #4489 e #4248 (grupo). Diferencas:
--   * o texto e a midia originais da mensagem vao para team_messages_apagadas, lida so por
--     administrador; na conversa fica "Mensagem apagada". Assim busca, previa e lista nao precisam
--     de tratamento especial e o texto nao continua acessivel a quem participa;
--   * a permissao de DELETE sai de team_messages e team_conversations (as PRs deixavam a de
--     mensagem);
--   * leave_team_group e remove_team_member arquivam o grupo vazio em vez de apagar.
-- Rollback: voltar as funcoes de antes e devolver GRANT DELETE; as colunas e a tabela nova ficam.

ALTER TABLE public.team_messages
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
COMMENT ON COLUMN public.team_messages.deleted_at IS
  'Quando o autor apagou a mensagem. O original fica em team_messages_apagadas.';

ALTER TABLE public.team_conversations
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS archived_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
COMMENT ON COLUMN public.team_conversations.archived_at IS
  'Quando o grupo foi arquivado. Arquivar tira o grupo da lista e guarda o historico.';

CREATE INDEX IF NOT EXISTS team_conversations_archived_at_idx
  ON public.team_conversations (archived_at) WHERE archived_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.team_messages_apagadas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES public.team_messages(id) ON DELETE RESTRICT,
  motivo text NOT NULL DEFAULT 'apagada' CHECK (motivo IN ('apagada', 'editada')),
  conversation_id uuid NOT NULL,
  sender_id uuid,
  content text,
  message_type text,
  media_url text,
  media_type text,
  media_bucket text,
  media_path text,
  deleted_by uuid,
  deleted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS team_messages_apagadas_message_idx
  ON public.team_messages_apagadas (message_id, deleted_at DESC);
COMMENT ON TABLE public.team_messages_apagadas IS
  'Texto e midia originais das mensagens apagadas ou editadas do chat interno. So administrador le; so soft_delete_team_message e o gatilho team_messages_guarda_versao gravam. deleted_at e deleted_by sao de quando e por quem a mensagem mudou.';
ALTER TABLE public.team_messages_apagadas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.team_messages_apagadas FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.team_messages_apagadas TO authenticated;
GRANT SELECT, INSERT ON TABLE public.team_messages_apagadas TO service_role;
DROP POLICY IF EXISTS team_messages_apagadas_admin_le ON public.team_messages_apagadas;
CREATE POLICY team_messages_apagadas_admin_le ON public.team_messages_apagadas
  FOR SELECT TO authenticated USING (public.is_admin((SELECT auth.uid())));

DROP POLICY IF EXISTS "Senders can delete own messages" ON public.team_messages;
DROP POLICY IF EXISTS "Conversation creator or admin can delete" ON public.team_conversations;
REVOKE DELETE ON TABLE public.team_messages, public.team_conversations FROM anon, authenticated;

-- A marca de apagada (e a de grupo arquivado) so muda pelas funcoes; mensagem apagada nao se edita.
CREATE OR REPLACE FUNCTION public.team_chat_guarda_marcas()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $f$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME = 'team_messages' THEN
    IF OLD.deleted_at IS NOT NULL
       OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
       OR NEW.deleted_by IS DISTINCT FROM OLD.deleted_by THEN
      RAISE EXCEPTION 'team_message_deleted_only_via_rpc' USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.archived_at IS DISTINCT FROM OLD.archived_at
        OR NEW.archived_by IS DISTINCT FROM OLD.archived_by THEN
    RAISE EXCEPTION 'team_conversation_archive_only_via_rpc' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$f$;
REVOKE ALL ON FUNCTION public.team_chat_guarda_marcas() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS team_messages_guarda_marcas ON public.team_messages;
CREATE TRIGGER team_messages_guarda_marcas BEFORE UPDATE ON public.team_messages
  FOR EACH ROW EXECUTE FUNCTION public.team_chat_guarda_marcas();
DROP TRIGGER IF EXISTS team_conversations_guarda_marcas ON public.team_conversations;
CREATE TRIGGER team_conversations_guarda_marcas BEFORE UPDATE ON public.team_conversations
  FOR EACH ROW EXECUTE FUNCTION public.team_chat_guarda_marcas();

-- A trava de edicao (so o autor, ate 48 h, marca "editada") nao vale para a troca feita ao apagar.
CREATE OR REPLACE FUNCTION public.team_messages_edit_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
    RETURN NEW;
  END IF;
  IF OLD.sender_id IS DISTINCT FROM public.current_profile_id() THEN
    RAISE EXCEPTION 'only sender can edit message';
  END IF;
  IF OLD.created_at < now() - interval '48 hours' THEN
    RAISE EXCEPTION 'edit window expired (48h)';
  END IF;
  NEW.is_edited := true;
  NEW.updated_at := now();
  RETURN NEW;
END;
$function$;

-- Editar tambem guarda o que estava escrito, como no atendimento. Vem depois das travas de autoria
-- e prazo (team_messages_edit_guard_trig, team_messages_guarda_marcas).
CREATE OR REPLACE FUNCTION public.team_messages_guarda_versao()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $f$
BEGIN
  INSERT INTO public.team_messages_apagadas (
    message_id, motivo, conversation_id, sender_id, content, message_type,
    media_url, media_type, media_bucket, media_path, deleted_by
  ) VALUES (
    OLD.id, 'editada', OLD.conversation_id, OLD.sender_id, OLD.content, OLD.message_type,
    OLD.media_url, OLD.media_type, OLD.media_bucket, OLD.media_path, public.current_profile_id()
  );
  RETURN NEW;
END;
$f$;
REVOKE ALL ON FUNCTION public.team_messages_guarda_versao() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS team_messages_guarda_versao ON public.team_messages;
CREATE TRIGGER team_messages_guarda_versao
  BEFORE UPDATE OF content, media_url, media_bucket, media_path ON public.team_messages
  FOR EACH ROW
  WHEN (
    OLD.deleted_at IS NULL AND NEW.deleted_at IS NULL
    AND (
      NEW.content IS DISTINCT FROM OLD.content
      OR (OLD.media_url IS NOT NULL AND NEW.media_url IS DISTINCT FROM OLD.media_url)
      OR (OLD.media_path IS NOT NULL
          AND (NEW.media_path, NEW.media_bucket) IS DISTINCT FROM (OLD.media_path, OLD.media_bucket))
    )
  )
  EXECUTE FUNCTION public.team_messages_guarda_versao();

CREATE OR REPLACE FUNCTION public.soft_delete_team_message(p_message_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $f$
DECLARE
  v_profile_id uuid := public.current_profile_id();
  v_row public.team_messages%ROWTYPE;
BEGIN
  IF v_profile_id IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;

  SELECT * INTO v_row FROM public.team_messages WHERE id = p_message_id FOR UPDATE;
  -- Mensagem alheia responde igual a inexistente.
  IF NOT FOUND OR v_row.sender_id IS DISTINCT FROM v_profile_id THEN
    RAISE EXCEPTION 'not_found_or_not_author' USING ERRCODE = '42501';
  END IF;

  IF v_row.deleted_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', true, 'already_deleted', true, 'message_id', p_message_id);
  END IF;

  INSERT INTO public.team_messages_apagadas (
    message_id, conversation_id, sender_id, content, message_type,
    media_url, media_type, media_bucket, media_path, deleted_by
  ) VALUES (
    v_row.id, v_row.conversation_id, v_row.sender_id, v_row.content, v_row.message_type,
    v_row.media_url, v_row.media_type, v_row.media_bucket, v_row.media_path, v_profile_id
  );

  UPDATE public.team_messages
     SET deleted_at = now(), deleted_by = v_profile_id,
         content = 'Mensagem apagada', message_type = 'text',
         media_url = NULL, media_type = NULL, media_bucket = NULL, media_path = NULL
   WHERE id = p_message_id;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (auth.uid(), 'team_message_soft_deleted', 'team_messages', p_message_id,
          jsonb_build_object('conversation_id', v_row.conversation_id, 'message_type', v_row.message_type));

  RETURN jsonb_build_object('ok', true, 'already_deleted', false, 'message_id', p_message_id);
END;
$f$;
REVOKE ALL ON FUNCTION public.soft_delete_team_message(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.soft_delete_team_message(uuid) TO authenticated;

-- Arquivar e voltar: quem criou, quem e dono do grupo, ou admin/supervisor (mesma regra de antes
-- para excluir, mais o dono do grupo).
-- Arquivar grupo desta PR. Assinatura (uuid, boolean) SEM DEFAULT para NAO
-- sobrecarregar a archive_team_conversation(uuid) de 20261231151000 (lote2i):
-- fica ambigua no PostgREST (o front manda so { p_conversation_id }).
-- Quem chama com 1 arg pega a da lote2i; quem chama com 2 (arquivar/desarquivar)
-- pega esta. As duas gravam o mesmo archived_at/archived_by.
CREATE OR REPLACE FUNCTION public.pode_arquivar_team_conversation(p_conversation_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $f$
  SELECT public.is_admin_or_supervisor(auth.uid())
      OR EXISTS (
        SELECT 1 FROM public.team_conversations c
         WHERE c.id = p_conversation_id
           AND (c.created_by = public.current_profile_id()
                OR EXISTS (SELECT 1 FROM public.team_conversation_members m
                            WHERE m.conversation_id = c.id
                              AND m.profile_id = public.current_profile_id()
                              AND m.member_role = 'owner')));
$f$;
REVOKE ALL ON FUNCTION public.pode_arquivar_team_conversation(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.archive_team_conversation(p_conversation_id uuid, p_archived boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $f$
DECLARE
  v_profile_id uuid := public.current_profile_id();
  v_conv record;
BEGIN
  IF v_profile_id IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;

  SELECT c.id, c.type, c.archived_at INTO v_conv
    FROM public.team_conversations c WHERE c.id = p_conversation_id FOR UPDATE;
  IF v_conv.id IS NULL THEN RAISE EXCEPTION 'conversation_not_found'; END IF;
  IF v_conv.type NOT IN ('group', 'department') THEN RAISE EXCEPTION 'not_a_group_conversation'; END IF;
  IF public.pode_arquivar_team_conversation(p_conversation_id) IS NOT TRUE THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  -- Idempotente: repetir nao troca quem arquivou nem a data.
  IF (v_conv.archived_at IS NOT NULL) = p_archived THEN
    RETURN jsonb_build_object('ok', true, 'changed', false, 'archived', v_conv.archived_at IS NOT NULL);
  END IF;

  UPDATE public.team_conversations
     SET archived_at = CASE WHEN p_archived THEN now() END,
         archived_by = CASE WHEN p_archived THEN v_profile_id END
   WHERE id = p_conversation_id;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (auth.uid(), CASE WHEN p_archived THEN 'archive' ELSE 'unarchive' END,
          'team_conversation', p_conversation_id, jsonb_build_object('type', v_conv.type));

  RETURN jsonb_build_object('ok', true, 'changed', true, 'archived', p_archived);
END;
$f$;
REVOKE ALL ON FUNCTION public.archive_team_conversation(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.archive_team_conversation(uuid, boolean) TO authenticated;



-- As tres funcoes abaixo sao as que estao em producao; muda so o trecho comentado.
CREATE OR REPLACE FUNCTION public.leave_team_group(p_conversation_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile_id  uuid := public.current_profile_id();
  v_conv        RECORD;
  v_role        text;
  v_owner_count int;
  v_total_count int;
  v_next_owner  uuid;
BEGIN
  IF v_profile_id IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;

  SELECT id, type, created_by INTO v_conv
  FROM public.team_conversations WHERE id = p_conversation_id FOR UPDATE;
  IF v_conv.id IS NULL THEN RAISE EXCEPTION 'conversation_not_found'; END IF;
  IF v_conv.type NOT IN ('group','department') THEN RAISE EXCEPTION 'not_a_group_conversation'; END IF;

  SELECT tcm.member_role INTO v_role
  FROM public.team_conversation_members tcm
  WHERE tcm.conversation_id = p_conversation_id AND tcm.profile_id = v_profile_id;
  IF v_role IS NULL THEN RAISE EXCEPTION 'not_a_member'; END IF;

  SELECT
    COUNT(*) FILTER (WHERE tcm.member_role = 'owner') AS owners,
    COUNT(*) AS total
  INTO v_owner_count, v_total_count
  FROM public.team_conversation_members tcm
  WHERE tcm.conversation_id = p_conversation_id;

  IF v_role = 'owner' AND v_owner_count = 1 AND v_total_count > 1 THEN
    SELECT tcm.profile_id INTO v_next_owner
    FROM public.team_conversation_members tcm
    WHERE tcm.conversation_id = p_conversation_id AND tcm.profile_id <> v_profile_id
    ORDER BY tcm.joined_at ASC LIMIT 1;
    UPDATE public.team_conversation_members
      SET member_role = 'owner'
      WHERE conversation_id = p_conversation_id AND profile_id = v_next_owner;
  END IF;

  DELETE FROM public.team_conversation_members
  WHERE conversation_id = p_conversation_id AND profile_id = v_profile_id;

  IF v_total_count = 1 THEN
    -- Grupo vazio fica arquivado, com o historico.
    UPDATE public.team_conversations SET archived_at = now(), archived_by = v_profile_id WHERE id = p_conversation_id;
    RETURN jsonb_build_object('ok',true,'left',true,'group_deleted',true,'conversation_id',p_conversation_id);
  END IF;

  RETURN jsonb_build_object('ok',true,'left',true,'group_deleted',false,'new_owner',v_next_owner,'conversation_id',p_conversation_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.remove_team_member(p_conversation_id uuid, p_profile_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_actor_id    uuid := public.current_profile_id();
  v_conv        RECORD;
  v_actor_role  text;
  v_target_role text;
  v_total_count int;
BEGIN
  IF v_actor_id IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF v_actor_id = p_profile_id THEN RAISE EXCEPTION 'cannot_remove_self'; END IF;

  SELECT id, type, created_by INTO v_conv
  FROM public.team_conversations WHERE id = p_conversation_id FOR UPDATE;
  IF v_conv.id IS NULL THEN RAISE EXCEPTION 'conversation_not_found'; END IF;
  IF v_conv.type NOT IN ('group','department') THEN RAISE EXCEPTION 'not_a_group_conversation'; END IF;

  SELECT tcm.member_role INTO v_actor_role
  FROM public.team_conversation_members tcm
  WHERE tcm.conversation_id = p_conversation_id AND tcm.profile_id = v_actor_id;
  IF v_actor_role IS NULL THEN RAISE EXCEPTION 'actor_not_a_member'; END IF;

  IF v_actor_role <> 'owner' AND v_conv.created_by <> v_actor_id THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  SELECT tcm.member_role INTO v_target_role
  FROM public.team_conversation_members tcm
  WHERE tcm.conversation_id = p_conversation_id AND tcm.profile_id = p_profile_id;
  IF v_target_role IS NULL THEN RAISE EXCEPTION 'target_not_a_member'; END IF;

  IF v_actor_role <> 'owner' AND v_target_role = 'owner' THEN
    RAISE EXCEPTION 'cannot_remove_owner';
  END IF;

  DELETE FROM public.team_conversation_members
  WHERE conversation_id = p_conversation_id AND profile_id = p_profile_id;

  SELECT COUNT(*) INTO v_total_count
  FROM public.team_conversation_members WHERE conversation_id = p_conversation_id;

  IF v_total_count = 0 THEN
    -- Grupo vazio fica arquivado, com o historico.
    UPDATE public.team_conversations SET archived_at = now(), archived_by = v_actor_id WHERE id = p_conversation_id;
    RETURN jsonb_build_object('ok',true,'removed',true,'group_deleted',true,'conversation_id',p_conversation_id,'profile_id',p_profile_id);
  END IF;

  RETURN jsonb_build_object('ok',true,'removed',true,'group_deleted',false,'conversation_id',p_conversation_id,'profile_id',p_profile_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_team_inbox()
 RETURNS TABLE(conversation_id uuid, conversation_type text, conversation_name text, department_id uuid, last_message_at timestamp with time zone, last_message_text text, last_sender_id uuid, unread_count bigint, is_muted boolean, member_count bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_profile_id uuid := public.current_profile_id();
BEGIN
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  RETURN QUERY
  SELECT
    c.id,
    c.type,
    c.name,
    c.department_id,
    c.updated_at,
    lm.content,
    lm.sender_id,
    COALESCE(unread.cnt, 0)::bigint,
    COALESCE(m.is_muted, false),
    COALESCE(mc.cnt, 0)::bigint
  FROM public.team_conversations c
  JOIN public.team_conversation_members m
    ON m.conversation_id = c.id AND m.profile_id = v_profile_id
  LEFT JOIN LATERAL (
    SELECT msg.content, msg.sender_id
      FROM public.team_messages msg
     WHERE msg.conversation_id = c.id
     ORDER BY msg.created_at DESC
     LIMIT 1
  ) lm ON true
  LEFT JOIN LATERAL (
    SELECT count(*) AS cnt
      FROM public.team_messages msg
     WHERE msg.conversation_id = c.id
       AND msg.sender_id <> v_profile_id
       AND NOT EXISTS (
         SELECT 1 FROM public.team_message_receipts r
          WHERE r.message_id = msg.id
            AND r.profile_id = v_profile_id
            AND r.status = 'read'
       )
  ) unread ON true
  LEFT JOIN LATERAL (
    SELECT count(*) AS cnt
      FROM public.team_conversation_members mc2
     WHERE mc2.conversation_id = c.id
  ) mc ON true
  -- Grupo arquivado sai da lista.
  WHERE c.archived_at IS NULL
  ORDER BY c.updated_at DESC NULLS LAST;
END;
$function$;

-- As funcoes que ja existiam seguem fechadas a visitante, como em producao.
-- Corpo de producao de 27/12/2026 com um filtro a mais.
CREATE OR REPLACE FUNCTION public.get_team_unread_counts()
 RETURNS TABLE(conversation_id uuid, unread_count bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT
    m.conversation_id,
    count(*) AS unread_count
  FROM public.team_messages m
  JOIN public.team_conversation_members mem
    ON mem.conversation_id = m.conversation_id
  WHERE
    mem.profile_id = (SELECT id FROM public.profiles WHERE user_id = auth.uid())
    AND (mem.last_read_at IS NULL OR m.created_at > mem.last_read_at)
    AND m.sender_id <> (SELECT id FROM public.profiles WHERE user_id = auth.uid())
    -- Grupo arquivado saiu da lista: nao soma no contador.
    AND NOT EXISTS (
      SELECT 1 FROM public.team_conversations c
       WHERE c.id = m.conversation_id AND c.archived_at IS NOT NULL
    )
  GROUP BY m.conversation_id;
$function$;
REVOKE ALL ON FUNCTION public.get_team_unread_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_team_unread_counts() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.team_messages_edit_guard(),
  public.leave_team_group(uuid),
  public.remove_team_member(uuid, uuid),
  public.get_team_inbox()
  FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.leave_team_group(uuid),
  public.remove_team_member(uuid, uuid),
  public.get_team_inbox()
  TO authenticated, service_role;

-- <<< PARTE CHAT_INTERNO

-- >>> PARTE TENTATIVAS_DE_LOGIN
-- PR #4407: destravar o login registra em vez de apagar
-- Tentativas de login: destravar passa a zerar o contador e registrar, sem apagar a linha.
--
-- Origem: PR #4407. Diferencas: os corpos partem dos que estao em producao (a PR partia de versoes
-- mais antigas) e record_failed_login nao vem aqui, porque a PR a repetia sem mudanca.
-- A rotina de 90 dias ja esta desligada desde a 20261225200000; aqui o comando dela deixa de apagar.
-- Rollback: voltar clear_login_attempts e admin_unlock_login de antes; as colunas ficam.

ALTER TABLE public.login_attempts
  ADD COLUMN IF NOT EXISTS cleared_at timestamptz,
  ADD COLUMN IF NOT EXISTS cleared_reason text;
COMMENT ON COLUMN public.login_attempts.cleared_at IS
  'Quando o contador foi zerado. A linha nunca e apagada.';
COMMENT ON COLUMN public.login_attempts.cleared_reason IS
  'Quem zerou: papel que chamou clear_login_attempts ou admin_unlock.';

DROP POLICY IF EXISTS "Only admins can delete login attempts" ON public.login_attempts;
REVOKE DELETE ON TABLE public.login_attempts FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.clear_login_attempts(p_email text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- Guard: service_role/postgres/supabase_admin podem limpar qualquer email.
  -- authenticated so pode limpar o proprio email (via compare case-insensitive).
  -- cron (session_user='postgres') cai no primeiro ramo e passa.
  -- CORRIGIDO: ->>> nao existe; operador correto e ->>'email' (double arrow).
  IF NOT (
       coalesce(auth.role(), session_user)
         IN ('service_role', 'postgres', 'supabase_admin')
  )
  AND NOT (
       auth.role() = 'authenticated'
       AND LOWER(coalesce(auth.jwt()->>'email','')) = LOWER(p_email)
  )
  THEN
    RAISE EXCEPTION 'clear_login_attempts: operacao nao autorizada para role=% email=%',
      coalesce(auth.role(),'none'), p_email;
  END IF;

  UPDATE public.login_attempts
     SET cleared_at = now(),
         cleared_reason = coalesce(nullif(auth.role(), ''), session_user::text),
         locked_until = NULL,
         attempt_count = 0,
         updated_at = now()
   WHERE email = LOWER(p_email);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_unlock_login(p_email text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_email text := lower(btrim(p_email));
  v_attempt_id uuid;
  v_attempts integer;
  v_locked_until timestamptz;
BEGIN
  IF NOT public.is_admin(v_actor) THEN RAISE EXCEPTION 'admin_required' USING ERRCODE = '42501'; END IF;
  IF v_email IS NULL OR v_email = '' THEN RAISE EXCEPTION 'invalid_email' USING ERRCODE = '22023'; END IF;
  SELECT la.id, la.attempt_count, la.locked_until INTO v_attempt_id, v_attempts, v_locked_until
    FROM public.login_attempts la WHERE la.email = v_email FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  UPDATE public.login_attempts
     SET cleared_at = now(), cleared_reason = 'admin_unlock', locked_until = NULL, attempt_count = 0, updated_at = now()
   WHERE id = v_attempt_id;
  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (v_actor, 'login_unlock', 'login_attempts', v_attempt_id,
    jsonb_build_object('email_masked', CASE WHEN position('@' IN v_email)>0 THEN left(split_part(v_email,'@',1),1)||'***@'||split_part(v_email,'@',2) ELSE '***' END, 'attempts',v_attempts,'was_locked',(v_locked_until IS NOT NULL AND v_locked_until>now())));
END;
$function$;

DO $rotina$
DECLARE v_job bigint;
BEGIN
  IF to_regclass('cron.job') IS NULL THEN RETURN; END IF;
  SELECT jobid INTO v_job FROM cron.job WHERE jobname = 'login-attempts-retention-90d' AND command ILIKE '%delete%';
  IF v_job IS NOT NULL THEN
    PERFORM cron.alter_job(v_job, command := $c$SELECT 1 /* desligada: tentativa de login nao se apaga */$c$, active := false);
  END IF;
END
$rotina$;

-- As funcoes que ja existiam seguem fechadas a visitante, como em producao.
REVOKE ALL ON FUNCTION public.clear_login_attempts(text),
  public.admin_unlock_login(text)
  FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.clear_login_attempts(text),
  public.admin_unlock_login(text)
  TO authenticated, service_role;

-- <<< PARTE TENTATIVAS_DE_LOGIN

-- >>> PARTE GUARDA_DO_TALKX
-- PR #3968: prazo de guarda das reservas de envio de teste
-- Prazo de guarda das reservas de envio de teste do Talk X (origem: PR #3968).
--
-- A rotina diaria do Talk X chama purge_talkx_expired_data; com os demais prazos em 36500 dias,
-- o unico que ainda apagava era este, com 90. As tres rotinas proprias de limpeza que a PR
-- desligava ja estao desligadas desde a 20261225200000.
-- Rollback: UPDATE public.talkx_settings SET value = '90'::jsonb WHERE key = 'retention_days_test_sends';
INSERT INTO public.talkx_settings AS s (key, value, description, updated_at)
VALUES ('retention_days_test_sends', '36500'::jsonb,
        'Limpeza desligada por regra do dono (nada se apaga): 36500 = 100 anos.', now())
ON CONFLICT (key) DO UPDATE
  SET value = EXCLUDED.value, description = EXCLUDED.description, updated_at = EXCLUDED.updated_at
  WHERE s.value IS DISTINCT FROM EXCLUDED.value;

-- <<< PARTE GUARDA_DO_TALKX

-- >>> PARTE MENSAGEM_DE_ATENDIMENTO
-- Conferencia do lote: "apagar" no atendimento guarda o original, como no chat interno
-- Hoje as tres telas que apagam mensagem trocam o texto por "[Mensagem apagada]" e o original se
-- perde (229 mensagens ate 27/12/2026). O texto, a legenda, a transcricao e o endereco da midia
-- passam a ir para messages_apagadas, lida so por administrador; na conversa fica a marca. A
-- versao anterior de mensagem editada tambem fica guardada.
-- Rollback: DROP TRIGGER trg_messages_guarda_original ON public.messages;
--           DROP FUNCTION public.messages_guarda_original(); a tabela fica, com o que guardou.
CREATE TABLE IF NOT EXISTS public.messages_apagadas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES public.messages(id) ON DELETE RESTRICT,
  contact_id uuid,
  sender text,
  message_type text,
  content text,
  caption text,
  transcription text,
  media_url text,
  motivo text NOT NULL CHECK (motivo IN ('apagada', 'editada')),
  alterada_por uuid,
  alterada_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_apagadas_message_idx
  ON public.messages_apagadas (message_id, alterada_em DESC);
COMMENT ON TABLE public.messages_apagadas IS
  'Original das mensagens de atendimento apagadas ou editadas. So administrador le; so o gatilho trg_messages_guarda_original grava.';
ALTER TABLE public.messages_apagadas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.messages_apagadas FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.messages_apagadas TO authenticated, service_role;
DROP POLICY IF EXISTS messages_apagadas_admin_le ON public.messages_apagadas;
CREATE POLICY messages_apagadas_admin_le ON public.messages_apagadas
  FOR SELECT TO authenticated USING (public.is_admin((SELECT auth.uid())));

CREATE OR REPLACE FUNCTION public.messages_guarda_original()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $f$
DECLARE
  v_apagou boolean := NEW.is_deleted IS TRUE AND OLD.is_deleted IS NOT TRUE;
BEGIN
  INSERT INTO public.messages_apagadas
    (message_id, contact_id, sender, message_type, content, caption, transcription, media_url, motivo, alterada_por)
  VALUES
    (OLD.id, OLD.contact_id, OLD.sender, OLD.message_type, OLD.content, OLD.caption, OLD.transcription,
     OLD.media_url, CASE WHEN v_apagou THEN 'apagada' ELSE 'editada' END, auth.uid());
  IF v_apagou THEN
    -- Quem participa da conversa deixa de alcancar o que foi apagado, inclusive legenda e midia.
    NEW.caption := NULL;
    NEW.transcription := NULL;
    NEW.media_url := NULL;
  END IF;
  RETURN NEW;
END;
$f$;
REVOKE ALL ON FUNCTION public.messages_guarda_original() FROM PUBLIC, anon, authenticated;

-- O nome vem depois das guardas trg_guard_*: elas conferem o que a tela mandou, e so entao o
-- original e guardado.
DROP TRIGGER IF EXISTS trg_messages_guarda_original ON public.messages;
CREATE TRIGGER trg_messages_guarda_original
  BEFORE UPDATE OF content, caption, transcription, media_url, is_deleted ON public.messages
  FOR EACH ROW
  WHEN (
    OLD.is_deleted IS NOT TRUE
    AND (
      NEW.is_deleted IS TRUE
      OR (coalesce(OLD.content, '') <> '' AND NEW.content IS DISTINCT FROM OLD.content)
      OR (coalesce(OLD.caption, '') <> '' AND NEW.caption IS DISTINCT FROM OLD.caption)
      OR (coalesce(OLD.transcription, '') <> '' AND NEW.transcription IS DISTINCT FROM OLD.transcription)
      OR (OLD.media_url IS NOT NULL AND NEW.media_url IS NULL)
    )
  )
  EXECUTE FUNCTION public.messages_guarda_original();

-- <<< PARTE MENSAGEM_DE_ATENDIMENTO

-- >>> PARTE EMAIL
-- Conferencia do lote: ninguem apaga conversa de e-mail nem e-mail
-- Tres portas apagavam: o dono da conta (politica de exclusao), o administrador (limpar dados de
-- conta desligada) e a sincronizacao (mensagem apagada no Gmail). Qualquer DELETE passa a marcar
-- arquivado_em e a linha fica; o que esta arquivado sai das telas. Se o Gmail voltar a mandar a
-- mensagem, ela reaparece. A conta com e-mails tambem nao pode ser apagada.
-- Rollback: a volta ensaiada fica com o coordenador; depois dela o arquivado reaparece nas telas.
ALTER TABLE public.email_threads ADD COLUMN IF NOT EXISTS arquivado_em timestamptz;
ALTER TABLE public.email_messages ADD COLUMN IF NOT EXISTS arquivado_em timestamptz;
COMMENT ON COLUMN public.email_threads.arquivado_em IS
  'Quando a conversa de e-mail saiu das telas. Acompanha as mensagens: volta quando uma delas volta.';
COMMENT ON COLUMN public.email_messages.arquivado_em IS
  'Quando o e-mail saiu das telas (apagado no Gmail ou conta limpa pelo administrador). A linha nunca e apagada.';

CREATE OR REPLACE FUNCTION public.email_arquiva_sem_apagar()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $f$
BEGIN
  IF TG_TABLE_NAME = 'email_messages' THEN
    UPDATE public.email_messages SET arquivado_em = now()
     WHERE id = OLD.id AND arquivado_em IS NULL;
    UPDATE public.email_threads AS t SET arquivado_em = now()
     WHERE t.id = OLD.thread_id
       AND t.arquivado_em IS NULL
       AND NOT EXISTS (SELECT 1 FROM public.email_messages m
                        WHERE m.thread_id = t.id AND m.arquivado_em IS NULL);
  ELSIF TG_TABLE_NAME = 'email_threads' THEN
    UPDATE public.email_messages SET arquivado_em = now()
     WHERE thread_id = OLD.id AND arquivado_em IS NULL;
    UPDATE public.email_threads SET arquivado_em = now()
     WHERE id = OLD.id AND arquivado_em IS NULL;
  END IF;
  -- Anexo acompanha o e-mail: fica guardado e some junto com ele.
  RETURN NULL;
END;
$f$;
REVOKE ALL ON FUNCTION public.email_arquiva_sem_apagar() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS email_arquiva_sem_apagar ON public.email_threads;
CREATE TRIGGER email_arquiva_sem_apagar BEFORE DELETE ON public.email_threads
  FOR EACH ROW EXECUTE FUNCTION public.email_arquiva_sem_apagar();
DROP TRIGGER IF EXISTS email_arquiva_sem_apagar ON public.email_messages;
CREATE TRIGGER email_arquiva_sem_apagar BEFORE DELETE ON public.email_messages
  FOR EACH ROW EXECUTE FUNCTION public.email_arquiva_sem_apagar();
DROP TRIGGER IF EXISTS email_arquiva_sem_apagar ON public.email_attachments;
CREATE TRIGGER email_arquiva_sem_apagar BEFORE DELETE ON public.email_attachments
  FOR EACH ROW EXECUTE FUNCTION public.email_arquiva_sem_apagar();

-- A sincronizacao grava com service_role. Se ela regrava um e-mail arquivado, o Gmail ainda o tem.
CREATE OR REPLACE FUNCTION public.email_volta_se_o_gmail_tem()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $f$
BEGIN
  IF current_user = 'service_role' AND NEW.arquivado_em IS NOT DISTINCT FROM OLD.arquivado_em THEN
    NEW.arquivado_em := NULL;
  END IF;
  RETURN NEW;
END;
$f$;
REVOKE ALL ON FUNCTION public.email_volta_se_o_gmail_tem() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS email_volta_se_o_gmail_tem ON public.email_messages;
CREATE TRIGGER email_volta_se_o_gmail_tem BEFORE UPDATE ON public.email_messages
  FOR EACH ROW WHEN (OLD.arquivado_em IS NOT NULL)
  EXECUTE FUNCTION public.email_volta_se_o_gmail_tem();

CREATE OR REPLACE FUNCTION public.email_conversa_acompanha()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $f$
BEGIN
  UPDATE public.email_threads SET arquivado_em = NULL
   WHERE id = NEW.thread_id AND arquivado_em IS NOT NULL;
  RETURN NULL;
END;
$f$;
REVOKE ALL ON FUNCTION public.email_conversa_acompanha() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS email_conversa_acompanha ON public.email_messages;
CREATE TRIGGER email_conversa_acompanha AFTER INSERT OR UPDATE ON public.email_messages
  FOR EACH ROW WHEN (NEW.arquivado_em IS NULL)
  EXECUTE FUNCTION public.email_conversa_acompanha();

DROP POLICY IF EXISTS "Users can delete threads of own accounts" ON public.email_threads;
REVOKE DELETE ON public.email_threads, public.email_messages, public.email_attachments FROM authenticated, anon;
-- Nem reescrever: so a sincronizacao (service_role) grava e-mail. Nenhuma tela usa o UPDATE direto.
REVOKE UPDATE ON public.email_threads, public.email_messages FROM authenticated, anon;
DROP POLICY IF EXISTS "e-mail arquivado sai das telas" ON public.email_threads;
CREATE POLICY "e-mail arquivado sai das telas" ON public.email_threads
  AS RESTRICTIVE FOR SELECT TO authenticated USING (arquivado_em IS NULL);
DROP POLICY IF EXISTS "e-mail arquivado sai das telas" ON public.email_messages;
CREATE POLICY "e-mail arquivado sai das telas" ON public.email_messages
  AS RESTRICTIVE FOR SELECT TO authenticated USING (arquivado_em IS NULL);

-- Apagar a conta levava conversas e e-mails por cascata.
ALTER TABLE public.email_threads
  DROP CONSTRAINT IF EXISTS email_threads_gmail_account_id_fkey,
  ADD CONSTRAINT email_threads_gmail_account_id_fkey
    FOREIGN KEY (gmail_account_id) REFERENCES public.gmail_accounts(id) ON DELETE RESTRICT;
ALTER TABLE public.email_messages
  DROP CONSTRAINT IF EXISTS email_messages_gmail_account_id_fkey,
  ADD CONSTRAINT email_messages_gmail_account_id_fkey
    FOREIGN KEY (gmail_account_id) REFERENCES public.gmail_accounts(id) ON DELETE RESTRICT;

-- Limpar conta desligada: mesmas exigencias de hoje, mas arquiva. As chaves do retorno sao as que
-- a tela ja le; rascunho fica como esta.
CREATE OR REPLACE FUNCTION public.purge_gmail_account_data(p_account_id uuid, p_confirm text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_account public.gmail_accounts; v_mask text;
  v_att bigint:=0; v_msg bigint:=0; v_thr bigint:=0; v_draft bigint:=0; v_details jsonb;
BEGIN
  IF public.is_admin(auth.uid()) IS NOT TRUE THEN RAISE EXCEPTION 'admin_required' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_account FROM public.gmail_accounts WHERE id=p_account_id FOR UPDATE;
  IF NOT FOUND OR v_account.is_active IS TRUE OR p_confirm IS DISTINCT FROM v_account.email_address THEN RAISE EXCEPTION 'purge_not_allowed' USING ERRCODE='22023'; END IF;
  SELECT count(*) INTO v_att FROM public.email_attachments a JOIN public.email_messages m ON m.id=a.email_message_id
   WHERE m.gmail_account_id=p_account_id AND m.arquivado_em IS NULL;
  UPDATE public.email_messages SET arquivado_em=now() WHERE gmail_account_id=p_account_id AND arquivado_em IS NULL;
  GET DIAGNOSTICS v_msg=ROW_COUNT;
  UPDATE public.email_threads SET arquivado_em=now() WHERE gmail_account_id=p_account_id AND arquivado_em IS NULL;
  GET DIAGNOSTICS v_thr=ROW_COUNT;
  v_mask:=left(split_part(v_account.email_address,'@',1),1)||'***@***';
  v_details:=jsonb_build_object('account_id',p_account_id,'email_masked',v_mask,'archived',true,'deleted',jsonb_build_object('email_attachments',v_att,'email_messages',v_msg,'email_threads',v_thr,'email_drafts',v_draft),'total_rows',v_att+v_msg+v_thr+v_draft);
  INSERT INTO public.audit_logs (user_id,action,entity_type,entity_id,details) VALUES (auth.uid(),'gmail_account_data_purged','gmail_account',p_account_id,v_details);
  RETURN v_details;
END;
$function$;
REVOKE ALL ON FUNCTION public.purge_gmail_account_data(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.purge_gmail_account_data(uuid, text) TO authenticated;
COMMENT ON FUNCTION public.purge_gmail_account_data(uuid, text) IS
  'Administrador tira das telas os e-mails de uma conta desligada. Arquiva (arquivado_em); nao apaga linha nenhuma. "deleted" no retorno e a contagem do que foi arquivado.';

-- <<< PARTE EMAIL

-- >>> PARTE SUSSURRO_E_MODELO
-- Conferencia do lote: sussurro nao se apaga, e modelo do Talk X so sai por arquivamento
-- (delete_talkx_template arquiva desde a 20261227100000). Nenhuma tela usa o DELETE direto.
-- Rollback: a volta ensaiada fica com o coordenador.
DROP POLICY IF EXISTS "Users can delete own whisper messages" ON public.whisper_messages;
REVOKE DELETE ON public.whisper_messages FROM authenticated, anon;
DROP POLICY IF EXISTS talkx_templates_delete ON public.talkx_templates;
REVOKE DELETE ON public.talkx_templates FROM authenticated, anon;

-- <<< PARTE SUSSURRO_E_MODELO

-- >>> PARTE ARQUIVO_EM_USO
-- Completa as PRs #4399, #4398 e #4404: o arquivo do que foi arquivado tambem fica
-- O arquivo tambem fica: hoje quem usa o app consegue remover do armazenamento um arquivo que uma
-- mensagem, figurinha, audio, emoji ou artigo ainda usa, e arquivar a linha nao adiantaria.
-- Continua permitido remover arquivo que nenhuma linha cita (envio cancelado antes de salvar).
-- Uma politica restritiva so, por cima das que existem: nenhuma delas muda.
-- Rollback: DROP POLICY "arquivo em uso nao se apaga" ON storage.objects;
--           DROP POLICY "arquivo em uso nao se troca" ON storage.objects;
--           DROP FUNCTION public.arquivo_em_uso(text, text);

CREATE OR REPLACE FUNCTION public.arquivo_em_uso(p_bucket text, p_nome text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $f$
  WITH alvo AS (
    SELECT '/' || p_bucket || '/' || p_nome AS cru,
           '/' || p_bucket || '/' || replace(p_nome, ' ', '%20') AS codificado
  )
  SELECT EXISTS (
    SELECT 1 FROM alvo a WHERE
         EXISTS (SELECT 1 FROM public.messages_apagadas m WHERE m.media_url IS NOT NULL AND (position(a.cru IN m.media_url) > 0 OR position(a.codificado IN m.media_url) > 0))
      OR EXISTS (SELECT 1 FROM public.messages m WHERE m.media_url IS NOT NULL AND (position(a.cru IN m.media_url) > 0 OR position(a.codificado IN m.media_url) > 0))
      OR EXISTS (SELECT 1 FROM public.scheduled_messages s WHERE position(a.cru IN s.media_url) > 0 OR position(a.codificado IN s.media_url) > 0)
      OR EXISTS (SELECT 1 FROM public.whisper_messages w WHERE w.audio_path = p_nome OR position(a.cru IN w.audio_path) > 0)
      OR EXISTS (SELECT 1 FROM public.stickers x WHERE position(a.cru IN x.image_url) > 0 OR position(a.codificado IN x.image_url) > 0)
      OR EXISTS (SELECT 1 FROM public.audio_memes x WHERE position(a.cru IN x.audio_url) > 0 OR position(a.codificado IN x.audio_url) > 0)
      OR EXISTS (SELECT 1 FROM public.custom_emojis x WHERE position(a.cru IN x.image_url) > 0 OR position(a.codificado IN x.image_url) > 0)
      OR EXISTS (SELECT 1 FROM public.knowledge_base_files k WHERE position(a.cru IN k.file_url) > 0 OR position(a.codificado IN k.file_url) > 0 OR k.file_url = p_nome)
      OR EXISTS (SELECT 1 FROM public.multiplix_blocks b WHERE position(a.cru IN b.media_url) > 0 OR position(a.codificado IN b.media_url) > 0)
      OR EXISTS (SELECT 1 FROM public.multiplix_dispatches d WHERE position(a.cru IN d.media_url) > 0 OR position(a.codificado IN d.media_url) > 0)
      OR EXISTS (SELECT 1 FROM public.team_messages t WHERE (t.media_bucket = p_bucket AND t.media_path = p_nome) OR position(a.cru IN t.media_url) > 0)
      OR EXISTS (SELECT 1 FROM public.team_messages_apagadas t WHERE (t.media_bucket = p_bucket AND t.media_path = p_nome) OR position(a.cru IN t.media_url) > 0)
  );
$f$;

REVOKE ALL ON FUNCTION public.arquivo_em_uso(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.arquivo_em_uso(text, text) TO authenticated, service_role;
COMMENT ON FUNCTION public.arquivo_em_uso(text, text) IS
  'Diz se alguma linha do app cita o arquivo do armazenamento. Usada pelas politicas que impedem apagar, mover ou sobrescrever arquivo em uso.';

DROP POLICY IF EXISTS "arquivo em uso nao se apaga" ON storage.objects;
CREATE POLICY "arquivo em uso nao se apaga" ON storage.objects
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (
    bucket_id NOT IN ('whatsapp-media', 'audio-messages', 'team-chat-files', 'stickers', 'audio-memes', 'custom-emojis')
    OR NOT public.arquivo_em_uso(bucket_id, name)
  );

-- Mover, renomear ou enviar outro arquivo por cima tambem perde o original.
DROP POLICY IF EXISTS "arquivo em uso nao se troca" ON storage.objects;
CREATE POLICY "arquivo em uso nao se troca" ON storage.objects
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (
    bucket_id NOT IN ('whatsapp-media', 'audio-messages', 'team-chat-files', 'stickers', 'audio-memes', 'custom-emojis')
    OR NOT public.arquivo_em_uso(bucket_id, name)
  );

-- <<< PARTE ARQUIVO_EM_USO
-- <<< PARTE LOTE_NADA_SE_APAGA

-- >>> PARTE AVISO_DOS_SISTEMAS | 20261227150000_aviso_sistema_chat_interno.sql | sha256 6eb2a87ab367aa9b8911c75755ac47c058342b2343b35da96e177031fe39d8c3
-- Aviso de sistema no chat interno (decisao do dono, 25/12: avisos dos sistemas a
-- colaboradores saem no chat interno do Zapp, nao por WhatsApp).
--
-- Desenho:
--  * mensagem SEM remetente (`sender_id IS NULL`, `message_type = 'system'`). Nao
--    cria usuario ficticio, e nenhum usuario logado consegue forjar: as policies
--    exigem `sender_id = perfil proprio`.
--  * um canal "Avisos do sistema" por pessoa, so com ela dentro, registrado em
--    `team_notice_channels` (nao em metadata, que o usuario poderia imitar).
--  * idempotencia em `team_system_notices` (sistema, chave, destinatario).
--  * leitura: os mesmos recibos do chat (`team_message_receipts`); por isso as tres
--    contagens passam a usar IS DISTINCT FROM (com remetente nulo, `<>` excluia o aviso).
--  * o canal nao se arquiva nem se abandona: aviso entregue tem de aparecer para a pessoa.
-- Contrato dos emissores: docs/integracoes/avisos-de-sistema.md.
-- Entra depois da 20261227110000 (grupo arquivado): get_team_inbox e get_team_unread_counts
-- partem do texto dela.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'team_conversations' AND column_name = 'archived_at'
  ) THEN
    RAISE EXCEPTION 'aplique antes a 20261227110000 (team_conversations.archived_at)';
  END IF;
END $$;

-- O espelho de producao nasceu sem esta coluna (CREATE TABLE IF NOT EXISTS pulou).
ALTER TABLE public.external_collaborators ADD COLUMN IF NOT EXISTS dp_colaborador_id text;

ALTER TABLE public.team_messages ALTER COLUMN sender_id DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.team_messages'::regclass AND conname = 'team_messages_sem_remetente_so_aviso'
  ) THEN
    ALTER TABLE public.team_messages ADD CONSTRAINT team_messages_sem_remetente_so_aviso
      CHECK (sender_id IS NOT NULL OR (message_type = 'system' AND media_url IS NULL AND media_path IS NULL));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.team_notice_channels (
  profile_id      uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL UNIQUE REFERENCES public.team_conversations(id) ON DELETE CASCADE,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.team_system_notices (
  sistema    text NOT NULL,
  chave      text NOT NULL,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  message_id uuid REFERENCES public.team_messages(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (sistema, chave, profile_id)
);
CREATE INDEX IF NOT EXISTS team_system_notices_message_id_idx ON public.team_system_notices (message_id);
CREATE INDEX IF NOT EXISTS team_system_notices_profile_id_idx ON public.team_system_notices (profile_id);

COMMENT ON TABLE public.team_notice_channels IS
  '[RLS-sem-policy: intencional] Canal "Avisos do sistema" de cada pessoa. So enviar_aviso_sistema (SECURITY DEFINER) e service_role.';
COMMENT ON TABLE public.team_system_notices IS
  '[RLS-sem-policy: intencional] Livro de idempotencia dos avisos de sistema. So enviar_aviso_sistema (SECURITY DEFINER) e service_role.';

ALTER TABLE public.team_notice_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_system_notices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.team_notice_channels, public.team_system_notices FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.team_notice_channels, public.team_system_notices TO service_role;

DROP POLICY IF EXISTS team_notice_channels_deny_clientes ON public.team_notice_channels;
CREATE POLICY team_notice_channels_deny_clientes ON public.team_notice_channels
  FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS team_system_notices_deny_clientes ON public.team_system_notices;
CREATE POLICY team_system_notices_deny_clientes ON public.team_system_notices
  FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

-- Nada se apaga: sair do "grupo" sendo o unico membro apagaria o canal e, em
-- cascata, o historico de avisos (leave_team_group).
CREATE OR REPLACE FUNCTION public.team_notice_channel_block_delete()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.team_notice_channels WHERE conversation_id = OLD.id) THEN
    RAISE EXCEPTION 'canal_de_avisos_nao_pode_ser_apagado' USING ERRCODE = '42501';
  END IF;
  RETURN OLD;
END;
$$;

-- Canal de uma pessoa so: nem admin coloca outra para ler os avisos dela.
CREATE OR REPLACE FUNCTION public.team_notice_channel_single_member()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.team_notice_channels
     WHERE conversation_id = NEW.conversation_id AND profile_id <> NEW.profile_id
  ) THEN
    RAISE EXCEPTION 'canal_de_avisos_e_individual' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

-- Arquivado, o canal some da lista e o aviso ficaria "entregue" sem ninguem ver.
CREATE OR REPLACE FUNCTION public.team_notice_channel_block_archive()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF NEW.archived_at IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.team_notice_channels WHERE conversation_id = NEW.id) THEN
    RAISE EXCEPTION 'canal_de_avisos_nao_pode_ser_arquivado' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

-- Sair do canal (ou ser removido dele) tem o mesmo efeito. A excecao e a exclusao do proprio
-- perfil: ai a linha some em cascata e nao ha mais a quem avisar.
CREATE OR REPLACE FUNCTION public.team_notice_channel_block_leave()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.team_notice_channels
              WHERE conversation_id = OLD.conversation_id AND profile_id = OLD.profile_id)
     AND EXISTS (SELECT 1 FROM public.profiles WHERE id = OLD.profile_id) THEN
    RAISE EXCEPTION 'canal_de_avisos_nao_permite_sair' USING ERRCODE = '42501';
  END IF;
  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.team_notice_channel_block_archive() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.team_notice_channel_block_leave() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.team_notice_channel_block_delete() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.team_notice_channel_single_member() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE TRIGGER team_notice_channel_block_delete_trig
  BEFORE DELETE ON public.team_conversations
  FOR EACH ROW EXECUTE FUNCTION public.team_notice_channel_block_delete();
CREATE OR REPLACE TRIGGER team_notice_channel_block_archive_trig
  BEFORE UPDATE OF archived_at ON public.team_conversations
  FOR EACH ROW EXECUTE FUNCTION public.team_notice_channel_block_archive();
CREATE OR REPLACE TRIGGER team_notice_channel_block_leave_trig
  BEFORE DELETE ON public.team_conversation_members
  FOR EACH ROW EXECUTE FUNCTION public.team_notice_channel_block_leave();
CREATE OR REPLACE TRIGGER team_notice_channel_single_member_trig
  BEFORE INSERT OR UPDATE OF conversation_id, profile_id ON public.team_conversation_members
  FOR EACH ROW EXECUTE FUNCTION public.team_notice_channel_single_member();

-- Porta unica do aviso. p_consultar = true so devolve o estado, sem gravar.
CREATE OR REPLACE FUNCTION public.enviar_aviso_sistema(
  p_sistema        text,
  p_chave          text,
  p_titulo         text DEFAULT NULL,
  p_texto          text DEFAULT NULL,
  p_colaborador_id text DEFAULT NULL,
  p_email          text DEFAULT NULL,
  p_consultar      boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_emails   text[];
  v_perfis   uuid[];
  v_perfil   uuid;
  v_conversa uuid;
  v_mensagem uuid;
  v_lido_em  timestamptz;
BEGIN
  IF coalesce(btrim(p_sistema), '') = '' OR coalesce(btrim(p_chave), '') = '' THEN
    RAISE EXCEPTION 'aviso_invalido' USING ERRCODE = '22023';
  END IF;

  IF p_colaborador_id IS NOT NULL THEN
    SELECT array_agg(DISTINCT lower(btrim(c.email))) INTO v_emails
      FROM public.external_collaborators c
     WHERE c.dp_colaborador_id = p_colaborador_id AND c.active;
  ELSE
    v_emails := ARRAY[lower(btrim(p_email))];
  END IF;

  -- E-mail de LOGIN confirmado (auth.users), nunca profiles.email, que e editavel.
  SELECT array_agg(p.id) INTO v_perfis
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.user_id
   WHERE lower(u.email) = ANY (v_emails)
     AND u.email_confirmed_at IS NOT NULL
     AND p.is_active IS TRUE;

  IF coalesce(cardinality(v_perfis), 0) <> 1 THEN
    RETURN jsonb_build_object('resultado', 'sem_destinatario');
  END IF;
  v_perfil := v_perfis[1];

  -- Serializa por pessoa: repeticao concorrente e criacao do canal.
  PERFORM pg_advisory_xact_lock(hashtextextended('aviso_sistema:' || v_perfil::text, 0));

  SELECT n.message_id INTO v_mensagem
    FROM public.team_system_notices n
   WHERE n.sistema = p_sistema AND n.chave = p_chave AND n.profile_id = v_perfil;

  IF FOUND THEN
    SELECT r.read_at INTO v_lido_em
      FROM public.team_message_receipts r
     WHERE r.message_id = v_mensagem AND r.profile_id = v_perfil AND r.status = 'read';
    RETURN jsonb_build_object('resultado', 'duplicado', 'aviso_id', v_mensagem,
                              'lido', FOUND, 'lido_em', v_lido_em);
  END IF;

  IF p_consultar THEN
    RETURN jsonb_build_object('resultado', 'desconhecido');
  END IF;

  IF coalesce(btrim(p_titulo), '') = '' OR coalesce(btrim(p_texto), '') = ''
     OR p_titulo ~ '[\r\n]' OR char_length(p_titulo) > 120 OR char_length(p_texto) > 700 THEN
    RAISE EXCEPTION 'aviso_invalido' USING ERRCODE = '22023';
  END IF;

  SELECT c.conversation_id INTO v_conversa
    FROM public.team_notice_channels c WHERE c.profile_id = v_perfil;

  IF v_conversa IS NULL THEN
    INSERT INTO public.team_conversations (type, name, created_by, metadata)
    VALUES ('group', 'Avisos do sistema', NULL, jsonb_build_object('aviso_sistema', true))
    RETURNING id INTO v_conversa;
    INSERT INTO public.team_notice_channels (profile_id, conversation_id) VALUES (v_perfil, v_conversa);
  ELSE
    -- Arquivado por fora das recusas acima (carga, correcao no banco): reabre antes de entregar.
    UPDATE public.team_conversations SET archived_at = NULL, archived_by = NULL
     WHERE id = v_conversa AND archived_at IS NOT NULL;
  END IF;

  INSERT INTO public.team_conversation_members (conversation_id, profile_id, member_role, last_read_at)
  VALUES (v_conversa, v_perfil, 'member', NULL)
  ON CONFLICT (conversation_id, profile_id) DO UPDATE SET is_archived = false;

  INSERT INTO public.team_messages (conversation_id, sender_id, content, message_type, metadata)
  VALUES (v_conversa, NULL, btrim(p_titulo) || E'\n' || btrim(p_texto), 'system',
          jsonb_build_object('aviso_sistema', jsonb_build_object('sistema', p_sistema, 'chave', p_chave)))
  RETURNING id INTO v_mensagem;

  INSERT INTO public.team_system_notices (sistema, chave, profile_id, message_id)
  VALUES (p_sistema, p_chave, v_perfil, v_mensagem);

  RETURN jsonb_build_object('resultado', 'entregue', 'aviso_id', v_mensagem, 'lido', false, 'lido_em', NULL);
END;
$$;

REVOKE ALL ON FUNCTION public.enviar_aviso_sistema(text, text, text, text, text, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enviar_aviso_sistema(text, text, text, text, text, text, boolean) TO service_role;

-- Contagens e marcacao de leitura: muda so a comparacao com o remetente. As duas primeiras sao
-- as da 20261227110000 (com o filtro de grupo arquivado); a terceira e a de producao.

CREATE OR REPLACE FUNCTION public.get_team_inbox()
 RETURNS TABLE(conversation_id uuid, conversation_type text, conversation_name text, department_id uuid, last_message_at timestamp with time zone, last_message_text text, last_sender_id uuid, unread_count bigint, is_muted boolean, member_count bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_profile_id uuid := public.current_profile_id();
BEGIN
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  RETURN QUERY
  SELECT
    c.id,
    c.type,
    c.name,
    c.department_id,
    c.updated_at,
    lm.content,
    lm.sender_id,
    COALESCE(unread.cnt, 0)::bigint,
    COALESCE(m.is_muted, false),
    COALESCE(mc.cnt, 0)::bigint
  FROM public.team_conversations c
  JOIN public.team_conversation_members m
    ON m.conversation_id = c.id AND m.profile_id = v_profile_id
  LEFT JOIN LATERAL (
    SELECT msg.content, msg.sender_id
      FROM public.team_messages msg
     WHERE msg.conversation_id = c.id
     ORDER BY msg.created_at DESC
     LIMIT 1
  ) lm ON true
  LEFT JOIN LATERAL (
    SELECT count(*) AS cnt
      FROM public.team_messages msg
     WHERE msg.conversation_id = c.id
       AND msg.sender_id IS DISTINCT FROM v_profile_id
       AND NOT EXISTS (
         SELECT 1 FROM public.team_message_receipts r
          WHERE r.message_id = msg.id
            AND r.profile_id = v_profile_id
            AND r.status = 'read'
       )
  ) unread ON true
  LEFT JOIN LATERAL (
    SELECT count(*) AS cnt
      FROM public.team_conversation_members mc2
     WHERE mc2.conversation_id = c.id
  ) mc ON true
  -- Grupo arquivado sai da lista.
  WHERE c.archived_at IS NULL
  ORDER BY c.updated_at DESC NULLS LAST;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_team_unread_counts()
 RETURNS TABLE(conversation_id uuid, unread_count bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT
    m.conversation_id,
    count(*) AS unread_count
  FROM public.team_messages m
  JOIN public.team_conversation_members mem
    ON mem.conversation_id = m.conversation_id
  WHERE
    mem.profile_id = (SELECT id FROM public.profiles WHERE user_id = auth.uid())
    AND (mem.last_read_at IS NULL OR m.created_at > mem.last_read_at)
    AND m.sender_id IS DISTINCT FROM (SELECT id FROM public.profiles WHERE user_id = auth.uid())
    -- Grupo arquivado saiu da lista: nao soma no contador.
    AND NOT EXISTS (
      SELECT 1 FROM public.team_conversations c
       WHERE c.id = m.conversation_id AND c.archived_at IS NOT NULL
    )
  GROUP BY m.conversation_id;
$function$;

CREATE OR REPLACE FUNCTION public.mark_team_conversation_read(p_conversation_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_profile_id uuid := public.current_profile_id();
  v_now        timestamptz := now();
BEGIN
  IF v_profile_id IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;

  -- Sem esta guarda, um perfil de OUTRO time gravava recibos de leitura numa conversa a que nao
  -- pertence: a funcao e SECURITY DEFINER e nao passa por RLS (auditoria Onda 3, achado 2).
  -- O helper recebe o id de `auth.users` (como em todas as policies: `is_team_conversation_member(
  -- auth.uid(), conversation_id)`), NAO o id de `profiles` — passar `v_profile_id` aqui fecharia o
  -- caminho legitimo junto (foi o que o harness B.3 pegou).
  IF NOT public.is_team_conversation_member(auth.uid(), p_conversation_id) THEN
    RAISE EXCEPTION 'not_member';
  END IF;

  INSERT INTO public.team_message_receipts(message_id, profile_id, status, delivered_at, read_at)
  SELECT m.id, v_profile_id, 'read', v_now, v_now
    FROM public.team_messages m
   WHERE m.conversation_id = p_conversation_id
     AND m.sender_id IS DISTINCT FROM v_profile_id
     AND NOT EXISTS (
       SELECT 1 FROM public.team_message_receipts r
        WHERE r.message_id = m.id AND r.profile_id = v_profile_id AND r.status = 'read'
     )
  ON CONFLICT (message_id, profile_id) DO UPDATE
     SET status = 'read', read_at = v_now;

  UPDATE public.team_conversation_members
     SET last_read_at = v_now
   WHERE conversation_id = p_conversation_id
     AND profile_id = v_profile_id;
END;
$function$;
-- <<< PARTE AVISO_DOS_SISTEMAS
