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
