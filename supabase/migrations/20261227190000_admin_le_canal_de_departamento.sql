-- Administrador pode ler o canal de um departamento de que não participa. Só leitura, só canal de
-- departamento, e toda abertura fica registrada (quem, qual canal, quando) no registro de auditoria.
--
-- As regras de acesso de team_messages e team_conversations NÃO mudam: conversa particular e grupo
-- seguem fechados para quem não participa, inclusive administrador e supervisor. O único caminho novo é
-- esta função, que procura apenas conversa do tipo 'department' e grava o registro na mesma transação
-- em que lê: sem registro não há leitura.
CREATE OR REPLACE FUNCTION public.read_department_channel(
  p_department_id uuid,
  p_before timestamptz DEFAULT NULL,
  p_limit integer DEFAULT 50
)
RETURNS TABLE(message_id uuid, sender_name text, content text, message_type text, has_attachment boolean, is_deleted boolean, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_conversation_id uuid;
  v_department_name text;
BEGIN
  IF v_uid IS NULL OR NOT public.is_admin(v_uid) THEN
    RAISE EXCEPTION 'read_department_channel: so administrador' USING ERRCODE = '42501';
  END IF;
  -- Conta desativada não lê, mesmo com o papel ainda gravado.
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = v_uid AND p.is_active IS TRUE) THEN
    RAISE EXCEPTION 'read_department_channel: conta inativa' USING ERRCODE = '42501';
  END IF;

  SELECT tc.id, d.name INTO v_conversation_id, v_department_name
  FROM public.team_conversations tc
  JOIN public.departments d ON d.id = tc.department_id
  WHERE tc.type = 'department' AND tc.department_id = p_department_id;
  IF v_conversation_id IS NULL THEN
    RAISE EXCEPTION 'read_department_channel: departamento sem canal' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (v_uid, 'department_channel_read', 'department', p_department_id, jsonb_build_object(
    'conversation_id', v_conversation_id,
    'department_name', v_department_name,
    'before', p_before,
    'is_member', EXISTS (
      SELECT 1 FROM public.team_conversation_members m
      JOIN public.profiles p ON p.id = m.profile_id
      WHERE m.conversation_id = v_conversation_id AND p.user_id = v_uid)
  ));

  RETURN QUERY
  SELECT tm.id, sender.name, tm.content, tm.message_type,
         (tm.media_path IS NOT NULL OR tm.media_url IS NOT NULL),
         -- deleted_at entra com o lote "nada se apaga"; sem a coluna, nenhuma está apagada.
         (to_jsonb(tm) ->> 'deleted_at') IS NOT NULL,
         tm.created_at
  FROM public.team_messages tm
  LEFT JOIN public.profiles sender ON sender.id = tm.sender_id
  WHERE tm.conversation_id = v_conversation_id
    AND (p_before IS NULL OR tm.created_at < p_before)
  ORDER BY tm.created_at DESC, tm.id DESC
  LIMIT least(greatest(coalesce(p_limit, 50), 1), 100);
END;
$function$;

COMMENT ON FUNCTION public.read_department_channel(uuid, timestamptz, integer) IS
  'Administrador lê o canal de um departamento, só leitura. Cada página lida grava audit_logs (department_channel_read). Conversa particular e grupo não passam por aqui.';

REVOKE ALL ON FUNCTION public.read_department_channel(uuid, timestamptz, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.read_department_channel(uuid, timestamptz, integer) TO authenticated;
