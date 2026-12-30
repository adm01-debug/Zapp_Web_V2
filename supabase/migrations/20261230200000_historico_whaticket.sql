-- Histórico completo do WhaTicket dentro do Zapp, por contato e em ordem cronológica.
--
-- Fica em tabela própria, e não em public.messages: dezenas de funções, SLA, painéis e robôs leem aquela
-- tabela e tratariam conversa de 2023 como conversa de agora. Aqui não há gatilho de automação nem tempo
-- real: gravar não envia, não reabre e não avisa ninguém. A tela junta as duas fontes por data.
--
-- Ordem do dono (30/12/2026): entra tudo e nada é apagado, anonimizado ou escondido. Por isso a mensagem
-- apagada no WhatsApp entra com conteúdo e marca, e nenhuma linha daqui aceita UPDATE de conteúdo ou DELETE.

SET lock_timeout = '3s';

CREATE TABLE public.historico_cargas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  origem text NOT NULL DEFAULT 'whaticket' CHECK (origem = 'whaticket'),
  descricao text NOT NULL,
  iniciada_em timestamptz NOT NULL DEFAULT now(),
  encerrada_em timestamptz,
  relatorio jsonb
);
COMMENT ON TABLE public.historico_cargas IS 'Cada execução da carga do histórico; permite conferir e localizar o que entrou em cada uma.';

-- Um arquivo por conteúdo: o mesmo PDF enviado a 50 clientes é guardado uma vez e aparece nas 50 conversas.
CREATE TABLE public.historico_arquivos (
  sha256 text PRIMARY KEY CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  caminho text NOT NULL UNIQUE,
  bytes bigint NOT NULL CHECK (bytes > 0),
  mimetype text NOT NULL,
  enviado_em timestamptz
);
COMMENT ON COLUMN public.historico_arquivos.enviado_em IS 'Preenchido só depois de o arquivo estar no Storage com tamanho conferido.';

-- Qual contato do Zapp corresponde a cada conversa do WhaTicket.
CREATE TABLE public.historico_conversas (
  id uuid PRIMARY KEY,                      -- id do contato no WhaTicket
  telefone text NOT NULL,
  nome text,
  grupo boolean NOT NULL DEFAULT false,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE RESTRICT,
  whatsapp_group_id uuid REFERENCES public.whatsapp_groups(id) ON DELETE RESTRICT,
  situacao text NOT NULL CHECK (situacao IN ('existente', 'criado', 'grupo', 'pendente')),
  motivo text,
  primeira_mensagem timestamptz,
  carga_id uuid NOT NULL REFERENCES public.historico_cargas(id),
  CHECK (situacao <> 'pendente' OR motivo IS NOT NULL),
  CHECK (situacao NOT IN ('existente', 'criado') OR contact_id IS NOT NULL),
  CHECK (NOT (contact_id IS NOT NULL AND whatsapp_group_id IS NOT NULL))
);
CREATE INDEX historico_conversas_contato_idx ON public.historico_conversas (contact_id);
CREATE INDEX historico_conversas_grupo_idx ON public.historico_conversas (whatsapp_group_id) WHERE whatsapp_group_id IS NOT NULL;
CREATE INDEX historico_conversas_carga_idx ON public.historico_conversas (carga_id);

CREATE TABLE public.mensagens_historico (
  id uuid PRIMARY KEY,                      -- id da mensagem no WhaTicket: repetir a carga não duplica
  conversa_id uuid NOT NULL REFERENCES public.historico_conversas(id) ON DELETE RESTRICT,
  atendimento_id uuid NOT NULL,
  criada_em timestamptz NOT NULL,
  ordem integer NOT NULL CHECK (ordem >= 0), -- posição na conversa; desempata mensagens do mesmo instante
  autor text NOT NULL CHECK (autor IN ('cliente', 'atendente')),
  atendente_codigo text,
  atendente_nome text,
  tipo text NOT NULL CHECK (tipo IN ('text', 'image', 'audio', 'video', 'document', 'sticker', 'location', 'contact', 'indisponivel')),
  tipo_origem text NOT NULL,
  conteudo text NOT NULL,
  arquivo_sha256 text REFERENCES public.historico_arquivos(sha256) ON DELETE RESTRICT,
  aviso text,                               -- por que não há arquivo, quando não há
  nota_interna boolean NOT NULL DEFAULT false,
  apagada boolean NOT NULL DEFAULT false,
  possivel_repetida boolean NOT NULL DEFAULT false,
  message_id uuid,                          -- a mesma mensagem em public.messages, quando já existia lá
  dados jsonb,
  carga_id uuid NOT NULL REFERENCES public.historico_cargas(id),
  CHECK (NOT (message_id IS NOT NULL AND possivel_repetida))
);
CREATE INDEX mensagens_historico_linha_idx ON public.mensagens_historico (conversa_id, criada_em DESC, ordem DESC);
CREATE INDEX mensagens_historico_arquivo_idx ON public.mensagens_historico (arquivo_sha256) WHERE arquivo_sha256 IS NOT NULL;
CREATE INDEX mensagens_historico_carga_idx ON public.mensagens_historico (carga_id);
CREATE INDEX mensagens_historico_texto_idx ON public.mensagens_historico USING gin (conteudo extensions.gin_trgm_ops);
CREATE INDEX mensagens_historico_data_idx ON public.mensagens_historico (criada_em DESC, id DESC);
CREATE INDEX mensagens_historico_tipo_idx ON public.mensagens_historico (tipo, criada_em DESC);
COMMENT ON COLUMN public.mensagens_historico.message_id IS
  'Preenchido quando a mensagem já estava no Zapp: a tela mostra a de public.messages e, se ela for apagada ou expurgada por prazo, volta a mostrar esta.';

-- Nada some nem muda depois de gravado, seja quem for.
CREATE FUNCTION public.historico_nao_se_apaga() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $function$
BEGIN
  RAISE EXCEPTION '%: o histórico do WhaTicket não se altera nem se apaga', TG_TABLE_NAME USING ERRCODE = '42501';
END;
$function$;
CREATE TRIGGER mensagens_historico_protegida BEFORE DELETE OR UPDATE OF id, conversa_id, atendimento_id, criada_em, ordem, autor,
  tipo, tipo_origem, conteudo, arquivo_sha256, aviso, nota_interna, apagada, dados, carga_id ON public.mensagens_historico
  FOR EACH ROW EXECUTE FUNCTION public.historico_nao_se_apaga();
CREATE TRIGGER mensagens_historico_sem_truncate BEFORE TRUNCATE ON public.mensagens_historico
  FOR EACH STATEMENT EXECUTE FUNCTION public.historico_nao_se_apaga();
CREATE TRIGGER historico_conversas_protegida BEFORE DELETE ON public.historico_conversas
  FOR EACH ROW EXECUTE FUNCTION public.historico_nao_se_apaga();
CREATE TRIGGER historico_arquivos_protegida BEFORE DELETE ON public.historico_arquivos
  FOR EACH ROW EXECUTE FUNCTION public.historico_nao_se_apaga();

-- Contato que tem histórico não é anonimizado: a rotina de prazo pula (mais abaixo) e este gatilho é a última barreira.
CREATE FUNCTION public.historico_contato_nao_anonimiza() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
BEGIN
  IF EXISTS (SELECT 1 FROM public.historico_conversas h WHERE h.contact_id = NEW.id) THEN
    RAISE EXCEPTION 'contato com histórico do WhaTicket não pode ser anonimizado' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;
CREATE TRIGGER contacts_historico_nao_anonimiza BEFORE UPDATE OF anonymized_at ON public.contacts
  FOR EACH ROW WHEN (NEW.anonymized_at IS NOT NULL AND OLD.anonymized_at IS NULL)
  EXECUTE FUNCTION public.historico_contato_nao_anonimiza();

-- As três funções abaixo já existiam; muda só o trecho comentado em cada uma.
-- A rotina de prazo pula contato com histórico, em vez de parar inteira no gatilho acima.
CREATE OR REPLACE FUNCTION public.lgpd_purge_por_prazo(p_limit integer DEFAULT 500) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_now              timestamptz := statement_timestamp();
  v_days_contacts    integer;
  v_days_messages    integer;
  v_contacts         integer := 0;
  v_messages         integer := 0;
  v_notes            integer := 0;
  v_media            integer := 0;
BEGIN
  IF NOT public.is_privileged_contact_caller() THEN
    RAISE EXCEPTION 'service_role_required' USING ERRCODE = '42501';
  END IF;
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50000 THEN
    RAISE EXCEPTION 'invalid_lgpd_purge_limit' USING ERRCODE = '22023';
  END IF;

  SELECT (settings.value #>> '{}')::integer INTO v_days_contacts
    FROM public.talkx_settings AS settings WHERE settings.key = 'retention_days_contacts';
  SELECT (settings.value #>> '{}')::integer INTO v_days_messages
    FROM public.talkx_settings AS settings WHERE settings.key = 'retention_days_messages';
  v_days_contacts := COALESCE(v_days_contacts, 730);
  v_days_messages := COALESCE(v_days_messages, 730);

  -- 1) mensagens vencidas: esvazia texto e midia, preserva a linha (contadores/relatorios)
  WITH vencidas AS (
    SELECT message.id
      FROM public.messages AS message
     WHERE message.anonymized_at IS NULL
       AND message.created_at < v_now - make_interval(days => v_days_messages)
       AND (message.content <> '' OR message.media_url IS NOT NULL)
     ORDER BY message.created_at
     LIMIT p_limit
     FOR UPDATE SKIP LOCKED
  )
  UPDATE public.messages AS message
     SET content = '[mensagem expurgada por prazo de retencao]',
         media_url = NULL,
         anonymized_at = v_now,
         updated_at = v_now
    FROM vencidas
   WHERE message.id = vencidas.id;
  GET DIAGNOSTICS v_messages = ROW_COUNT;

  -- 2) midia de mensagem antiga (90 dias) de contato anonimizado: so a URL sai
  WITH midias AS (
    SELECT message.id
      FROM public.messages AS message
      JOIN public.contacts AS contact ON contact.id = message.contact_id
     WHERE contact.anonymized_at IS NOT NULL
       AND message.media_url IS NOT NULL
       AND message.created_at < v_now - interval '90 days'
     ORDER BY message.created_at
     LIMIT p_limit
     FOR UPDATE OF message SKIP LOCKED
  )
  UPDATE public.messages AS message
     SET media_url = NULL,
         updated_at = v_now
    FROM midias
   WHERE message.id = midias.id;
  GET DIAGNOSTICS v_media = ROW_COUNT;

  -- 3) contatos vencidos: anonimiza sem apagar (FKs, historico de negocios e trilha ficam)
  WITH vencidos AS (
    SELECT contact.id
      FROM public.contacts AS contact
     WHERE contact.anonymized_at IS NULL
       AND contact.created_at < v_now - make_interval(days => v_days_contacts)
       AND NOT EXISTS (SELECT 1 FROM public.historico_conversas AS historico WHERE historico.contact_id = contact.id)
       AND NOT EXISTS (
         SELECT 1
           FROM public.messages AS message
          WHERE message.contact_id = contact.id
            AND message.anonymized_at IS NULL
            AND message.created_at >= v_now - make_interval(days => v_days_messages)
       )
     ORDER BY contact.created_at
     LIMIT p_limit
     FOR UPDATE OF contact SKIP LOCKED
  )
  UPDATE public.contacts AS contact
     SET name = 'Contato anonimizado',
         phone = 'anon-' || replace(contact.id::text, '-', ''),
         email = NULL,
         avatar_url = NULL,
         notes = NULL,
         tags = '{}',
         lead_origin = NULL,
         anonymized_at = v_now,
         updated_at = v_now
    FROM vencidos
   WHERE contact.id = vencidos.id;
  GET DIAGNOSTICS v_contacts = ROW_COUNT;

  -- 4) notas livres de contato anonimizado e vencido
  WITH notas AS (
    SELECT note.id
      FROM public.contact_notes AS note
      JOIN public.contacts AS contact ON contact.id = note.contact_id
     WHERE contact.anonymized_at IS NOT NULL
       AND note.created_at < v_now - make_interval(days => v_days_messages)
     ORDER BY note.created_at
     LIMIT p_limit
     FOR UPDATE OF note SKIP LOCKED
  )
  DELETE FROM public.contact_notes AS note
   USING notas
   WHERE note.id = notas.id;
  GET DIAGNOSTICS v_notes = ROW_COUNT;

  RETURN jsonb_build_object(
    'ran_at', v_now,
    'retention_days_contacts', v_days_contacts,
    'retention_days_messages', v_days_messages,
    'messages_anonymized', v_messages,
    'media_urls_cleared', v_media,
    'contacts_anonymized', v_contacts,
    'notes_deleted', v_notes
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.auto_assign_contact() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
DECLARE
  assigned_agent_id UUID;
BEGIN
  -- Contato criado pela carga do histórico entra sem dono (decisão do dono, 30/12/2026).
  IF NEW.lead_origin = 'whaticket_historico' AND public.is_privileged_contact_caller() THEN
    RETURN NEW;
  END IF;
  -- Find the first matching active rule for the connection
  SELECT agent_id INTO assigned_agent_id
  FROM public.client_wallet_rules
  WHERE is_active = true
    AND (whatsapp_connection_id IS NULL OR whatsapp_connection_id = NEW.whatsapp_connection_id)
  ORDER BY priority DESC, created_at ASC
  LIMIT 1;
  
  -- If a rule matches and contact has no assignment, assign it
  IF assigned_agent_id IS NOT NULL AND NEW.assigned_to IS NULL THEN
    NEW.assigned_to := assigned_agent_id;
  END IF;
  
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.auto_assign_to_queue_agent() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
DECLARE
  v_default_queue uuid;
BEGIN
  -- Contato criado pela carga do histórico entra sem dono (decisão do dono, 30/12/2026).
  IF NEW.lead_origin = 'whaticket_historico' AND public.is_privileged_contact_caller() THEN
    RETURN NEW;
  END IF;
  IF NEW.queue_id IS NULL AND NEW.assigned_to IS NULL THEN
    SELECT id INTO v_default_queue
    FROM public.queues
    WHERE is_active = true AND paused = false
    ORDER BY priority ASC, created_at ASC
    LIMIT 1;
    IF v_default_queue IS NOT NULL THEN
      NEW.queue_id := v_default_queue;
    END IF;
  END IF;

  IF NEW.queue_id IS NOT NULL AND NEW.assigned_to IS NULL THEN
    NEW.assigned_to := public.queue_pick_agent(NEW.queue_id, NEW.id);
  END IF;

  RETURN NEW;
END;
$$;

-- Cliente antigo que volta a escrever segue a distribuição normal de cliente novo; sem isto ficaria sem atendente.
CREATE FUNCTION public.historico_distribui_ao_voltar() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE
  v_fila uuid;
  v_dono uuid;
BEGIN
  -- Roda junto com a gravação da mensagem: um erro aqui não pode recusar a mensagem do cliente.
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.contacts c WHERE c.id = NEW.contact_id AND c.lead_origin = 'whaticket_historico'
                   AND c.assigned_to IS NULL AND c.queue_id IS NULL) THEN
      RETURN NULL;
    END IF;
    SELECT r.agent_id INTO v_dono FROM public.client_wallet_rules r
    WHERE r.is_active AND (r.whatsapp_connection_id IS NULL OR r.whatsapp_connection_id = NEW.whatsapp_connection_id)
    ORDER BY r.priority DESC, r.created_at LIMIT 1;
    IF v_dono IS NULL THEN
      SELECT q.id INTO v_fila FROM public.queues q WHERE q.is_active AND NOT q.paused ORDER BY q.priority, q.created_at LIMIT 1;
      IF v_fila IS NULL THEN
        RETURN NULL;
      END IF;
      v_dono := public.queue_pick_agent(v_fila, NEW.contact_id);
    END IF;
    UPDATE public.contacts SET queue_id = v_fila, assigned_to = v_dono
    WHERE id = NEW.contact_id AND assigned_to IS NULL AND queue_id IS NULL;
    RETURN NULL;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'historico_distribui_ao_voltar: %', SQLERRM;
  END;
  RETURN NULL;
END;
$function$;
CREATE TRIGGER historico_distribui_ao_voltar AFTER INSERT ON public.messages
  FOR EACH ROW WHEN (NEW.sender = 'contact' AND NEW.contact_id IS NOT NULL) EXECUTE FUNCTION public.historico_distribui_ao_voltar();

-- Leitura só pelas funções abaixo, que conferem quem pode ver o contato.
ALTER TABLE public.historico_cargas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historico_arquivos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historico_conversas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mensagens_historico ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.historico_cargas, public.historico_arquivos, public.historico_conversas, public.mensagens_historico
  FROM PUBLIC, anon, authenticated, service_role;
DO $$
BEGIN
  -- Papel de leitura dos agentes: recebe SELECT por padrão em tabela nova e ignora RLS.
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zapp_agente_leitura') THEN
    REVOKE ALL ON public.historico_cargas, public.historico_arquivos, public.historico_conversas, public.mensagens_historico FROM zapp_agente_leitura;
  END IF;
END
$$;
GRANT SELECT, INSERT, UPDATE ON public.historico_cargas, public.historico_arquivos, public.historico_conversas TO service_role;
GRANT SELECT, INSERT, UPDATE (message_id, possivel_repetida, atendente_nome) ON public.mensagens_historico TO service_role;

-- Liga cada conversa ao contato certo. Contato existente não é alterado; na dúvida, fica pendente.
CREATE FUNCTION public.historico_ligar_conversas(p_carga uuid, p_conexao uuid, p_conversas jsonb)
RETURNS TABLE (id uuid, contact_id uuid, situacao text, motivo text)
LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $function$
#variable_conflict use_column
DECLARE
  c record;
  v_fone text;
  v_achados uuid[];
  v_contato uuid;
  v_grupo uuid;
  v_situacao text;
  v_motivo text;
  v_dono uuid;
  v_fila uuid;
BEGIN
  FOR c IN SELECT * FROM jsonb_to_recordset(p_conversas) AS x(id uuid, telefone text, nome text, grupo boolean, primeira timestamptz, pendente text, com55 boolean)
           ORDER BY x.id LOOP
    CONTINUE WHEN EXISTS (SELECT 1 FROM public.historico_conversas h WHERE h.id = c.id);
    v_fone := regexp_replace(coalesce(c.telefone, ''), '\D', '', 'g');
    v_contato := NULL; v_grupo := NULL; v_motivo := c.pendente; v_situacao := 'pendente';
    IF v_motivo IS NOT NULL THEN
      NULL;
    ELSIF c.grupo THEN
      SELECT g.id INTO v_grupo FROM public.whatsapp_groups g WHERE split_part(g.group_id, '@', 1) = v_fone LIMIT 1;
      v_situacao := 'grupo';
    ELSIF length(v_fone) NOT BETWEEN 8 AND 13 THEN
      v_motivo := CASE WHEN v_fone = '' THEN 'sem numero' ELSE 'numero fora do formato' END;
    ELSE
      -- Celular ou fixo brasileiro gravado sem o 55: só vira 55 quando a mesma pessoa existe com 55, aqui ou no WhaTicket.
      IF v_fone ~ '^[1-9][1-9](9\d{8}|[2-9]\d{7})$' AND (c.com55 OR EXISTS (
           SELECT 1 FROM public.contacts k WHERE k.phone = ANY (public.phone_variants('55' || v_fone)))) THEN
        v_fone := '55' || v_fone;
      END IF;
      -- Mesma trava da entrada normal: contato novo não nasce duas vezes.
      PERFORM pg_advisory_xact_lock(hashtext('ingest_inbound_message:' || CASE
        WHEN v_fone LIKE '55%' AND length(v_fone) = 13 AND substr(v_fone, 5, 1) = '9'
          THEN substr(v_fone, 1, 4) || substr(v_fone, 6) ELSE v_fone END));
      SELECT array_agg(k.id) INTO v_achados FROM public.contacts k WHERE k.phone = ANY (public.phone_variants(v_fone));
      IF cardinality(v_achados) > 1 THEN
        v_motivo := 'telefone repetido no Zapp';
      ELSIF cardinality(v_achados) = 1 THEN
        v_contato := v_achados[1]; v_situacao := 'existente';
      ELSE
        -- Nasce resolvido: é registro do que passou, não conversa esperando resposta.
        INSERT INTO public.contacts AS k (phone, name, whatsapp_connection_id, conversation_status, lead_origin)
        VALUES (v_fone, coalesce(nullif(btrim(c.nome), ''), v_fone), p_conexao, 'resolved', 'whaticket_historico')
        RETURNING k.id, k.assigned_to, k.queue_id INTO v_contato, v_dono, v_fila;
        IF v_dono IS NOT NULL OR v_fila IS NOT NULL THEN
          RAISE EXCEPTION 'contato do histórico foi distribuído; deveria entrar sem dono e sem fila' USING ERRCODE = '55000';
        END IF;
        v_situacao := 'criado';
      END IF;
    END IF;
    INSERT INTO public.historico_conversas AS h (id, telefone, nome, grupo, contact_id, whatsapp_group_id, situacao, motivo, primeira_mensagem, carga_id)
    VALUES (c.id, v_fone, c.nome, coalesce(c.grupo, false), v_contato, v_grupo, v_situacao, v_motivo, c.primeira, p_carga);
  END LOOP;
  RETURN QUERY SELECT h.id, h.contact_id, h.situacao, h.motivo FROM public.historico_conversas h
    JOIN jsonb_to_recordset(p_conversas) AS x(id uuid) ON x.id = h.id;
END;
$function$;

-- Grava um lote inteiro ou nada. Devolve quantas entraram e quantas já estavam.
CREATE FUNCTION public.historico_gravar_lote(p_carga uuid, p_arquivos jsonb, p_mensagens jsonb)
RETURNS TABLE (gravadas integer, ja_existiam integer)
LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE
  v_total integer := jsonb_array_length(p_mensagens);
  v_novas integer;
BEGIN
  IF v_total > 5000 THEN
    RAISE EXCEPTION 'lote maior que 5000 mensagens' USING ERRCODE = '22023';
  END IF;
  -- Repetir a carga marca o que terminou de subir desde a anterior.
  INSERT INTO public.historico_arquivos AS f (sha256, caminho, bytes, mimetype, enviado_em)
  SELECT a.sha256, a.caminho, a.bytes, a.mimetype, CASE WHEN a.enviado THEN now() END
  FROM jsonb_to_recordset(p_arquivos) AS a(sha256 text, caminho text, bytes bigint, mimetype text, enviado boolean)
  ORDER BY a.sha256
  ON CONFLICT (sha256) DO UPDATE SET enviado_em = excluded.enviado_em WHERE f.enviado_em IS NULL AND excluded.enviado_em IS NOT NULL;
  INSERT INTO public.mensagens_historico (id, conversa_id, atendimento_id, criada_em, ordem, autor, atendente_codigo, atendente_nome,
    tipo, tipo_origem, conteudo, arquivo_sha256, aviso, nota_interna, apagada, possivel_repetida, message_id, dados, carga_id)
  SELECT m.id, m.conversa_id, m.atendimento_id, m.criada_em, m.ordem, m.autor, m.atendente_codigo, m.atendente_nome,
    m.tipo, m.tipo_origem, m.conteudo, m.arquivo_sha256, m.aviso, m.nota_interna, m.apagada, m.possivel_repetida, m.message_id, m.dados, p_carga
  FROM jsonb_to_recordset(p_mensagens) AS m(id uuid, conversa_id uuid, atendimento_id uuid, criada_em timestamptz, ordem integer,
    autor text, atendente_codigo text, atendente_nome text, tipo text, tipo_origem text, conteudo text, arquivo_sha256 text, aviso text,
    nota_interna boolean, apagada boolean, possivel_repetida boolean, message_id uuid, dados jsonb)
  ON CONFLICT (id) DO NOTHING;
  GET DIAGNOSTICS v_novas = ROW_COUNT;
  RETURN QUERY SELECT v_novas, v_total - v_novas;
END;
$function$;

-- Página da conversa para a tela: da mais nova para a mais antiga, a partir de um ponto.
CREATE FUNCTION public.historico_da_conversa(p_contact_id uuid, p_antes_de timestamptz DEFAULT NULL,
  p_antes_ordem integer DEFAULT NULL, p_antes_id uuid DEFAULT NULL, p_limite integer DEFAULT 50)
RETURNS TABLE (id uuid, criada_em timestamptz, ordem integer, autor text, atendente_nome text, atendente_codigo text, tipo text,
  conteudo text, arquivo_caminho text, arquivo_mimetype text, arquivo_bytes bigint, aviso text, nota_interna boolean,
  apagada boolean, possivel_repetida boolean, dados jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
#variable_conflict use_column
BEGIN
  IF public.is_contact_visible_to_user(p_contact_id, auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'sem acesso a este contato' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT m.id, m.criada_em, m.ordem, m.autor, m.atendente_nome, m.atendente_codigo, m.tipo, m.conteudo,
    CASE WHEN a.enviado_em IS NOT NULL THEN a.caminho END, a.mimetype, a.bytes, m.aviso, m.nota_interna, m.apagada, m.possivel_repetida, m.dados
  FROM public.historico_conversas h
  JOIN public.mensagens_historico m ON m.conversa_id = h.id
  LEFT JOIN public.historico_arquivos a ON a.sha256 = m.arquivo_sha256
  WHERE h.contact_id = p_contact_id AND (m.message_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.messages z WHERE z.id = m.message_id AND z.anonymized_at IS NULL))
    AND (p_antes_de IS NULL OR (m.criada_em, m.ordem, m.id) <
      (p_antes_de, coalesce(p_antes_ordem, 0), coalesce(p_antes_id, '00000000-0000-0000-0000-000000000000'::uuid)))
  ORDER BY m.criada_em DESC, m.ordem DESC, m.id DESC
  LIMIT least(greatest(coalesce(p_limite, 50), 1), 200);
END;
$function$;

-- Galeria: arquivos do contato, do mais novo para o mais antigo. O que já estava em public.messages aparece por lá.
CREATE FUNCTION public.historico_arquivos_do_contato(p_contact_id uuid, p_antes_de timestamptz DEFAULT NULL, p_antes_id uuid DEFAULT NULL,
  p_limite integer DEFAULT 60)
RETURNS TABLE (id uuid, criada_em timestamptz, autor text, atendente_nome text, tipo text, conteudo text, arquivo_caminho text,
  arquivo_mimetype text, arquivo_bytes bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
#variable_conflict use_column
BEGIN
  IF public.is_contact_visible_to_user(p_contact_id, auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'sem acesso a este contato' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT m.id, m.criada_em, m.autor, m.atendente_nome, m.tipo, m.conteudo, a.caminho, a.mimetype, a.bytes
  FROM public.historico_conversas h
  JOIN public.mensagens_historico m ON m.conversa_id = h.id
  JOIN public.historico_arquivos a ON a.sha256 = m.arquivo_sha256
  WHERE h.contact_id = p_contact_id AND (m.message_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.messages z WHERE z.id = m.message_id AND z.anonymized_at IS NULL)) AND a.enviado_em IS NOT NULL
    AND (p_antes_de IS NULL OR (m.criada_em, m.id) < (p_antes_de, coalesce(p_antes_id, '00000000-0000-0000-0000-000000000000'::uuid)))
  ORDER BY m.criada_em DESC, m.id DESC
  LIMIT least(greatest(coalesce(p_limite, 60), 1), 200);
END;
$function$;

CREATE FUNCTION public.historico_contar_arquivos(p_contact_id uuid)
RETURNS TABLE (tipo text, total bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
#variable_conflict use_column
BEGIN
  IF public.is_contact_visible_to_user(p_contact_id, auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'sem acesso a este contato' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT m.tipo, count(*)
  FROM public.historico_conversas h
  JOIN public.mensagens_historico m ON m.conversa_id = h.id
  JOIN public.historico_arquivos a ON a.sha256 = m.arquivo_sha256
  WHERE h.contact_id = p_contact_id AND (m.message_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.messages z WHERE z.id = m.message_id AND z.anonymized_at IS NULL)) AND a.enviado_em IS NOT NULL
  GROUP BY m.tipo;
END;
$function$;

-- Busca geral: as mais novas que casam, só de contatos que a pessoa pode ver.
CREATE FUNCTION public.historico_buscar(p_termo text, p_tipo text DEFAULT NULL, p_so_links boolean DEFAULT false,
  p_desde timestamptz DEFAULT NULL, p_tags text[] DEFAULT NULL, p_limite integer DEFAULT 20)
RETURNS TABLE (id uuid, contact_id uuid, contato_nome text, tipo text, conteudo text, criada_em timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'extensions', 'pg_temp' SET plan_cache_mode TO 'force_custom_plan' AS $function$
#variable_conflict use_column
DECLARE
  v_uid uuid := auth.uid();
  v_ve_tudo boolean := public.is_admin_or_supervisor(auth.uid());
  -- Mesma regra de is_contact_visible_to_user, calculada uma vez: por mensagem, a busca passava de 8 s.
  v_donos uuid[] := ARRAY(SELECT public.get_visible_agent_ids(auth.uid()));
  v_filas uuid[] := ARRAY(SELECT q.queue_id FROM public.queue_members q WHERE q.profile_id = public.get_profile_id_for_user(auth.uid()) AND q.is_active);
  -- Curingas do LIKE digitados pela pessoa valem como texto.
  v_termo text := '%' || replace(replace(replace(btrim(p_termo), '\', '\\'), '%', '\%'), '_', '\_') || '%';
BEGIN
  IF v_uid IS NULL OR (length(btrim(coalesce(p_termo, ''))) < 2 AND p_tipo IS NULL AND p_so_links IS NOT TRUE) THEN
    RETURN;
  END IF;
  RETURN QUERY
  SELECT m.id, c.id, btrim(c.name || ' ' || coalesce(c.surname, '')), m.tipo, m.conteudo, m.criada_em
  FROM public.mensagens_historico m
  JOIN public.historico_conversas h ON h.id = m.conversa_id
  JOIN public.contacts c ON c.id = h.contact_id
  WHERE (m.message_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.messages z WHERE z.id = m.message_id AND z.anonymized_at IS NULL))
    AND (v_termo IS NULL OR m.conteudo ILIKE v_termo)
    AND (p_tipo IS NULL OR m.tipo = p_tipo)
    AND (p_so_links IS NOT TRUE OR m.conteudo ILIKE '%http://%' OR m.conteudo ILIKE '%https://%' OR m.conteudo ILIKE '%www.%')
    AND (p_desde IS NULL OR m.criada_em >= p_desde)
    AND (p_tags IS NULL OR c.tags && p_tags)
    AND (v_ve_tudo OR c.assigned_to = ANY (v_donos) OR c.queue_id = ANY (v_filas))
  ORDER BY m.criada_em DESC, m.id DESC
  LIMIT least(greatest(coalesce(p_limite, 20), 1), 100);
END;
$function$;

-- Quem vê a conversa abre o arquivo dela.
CREATE FUNCTION public.historico_pode_abrir_arquivo(p_caminho text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.historico_arquivos a
    JOIN public.mensagens_historico m ON m.arquivo_sha256 = a.sha256
    JOIN public.historico_conversas h ON h.id = m.conversa_id
    WHERE a.caminho = p_caminho AND CASE WHEN h.contact_id IS NULL THEN public.is_admin_or_supervisor(auth.uid())
      ELSE public.is_contact_visible_to_user(h.contact_id, auth.uid()) END);
$function$;

-- Pasta privada dos anexos; só o carregador grava, com a chave de serviço.
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('whaticket-historico', 'whaticket-historico', false, 1073741824) ON CONFLICT (id) DO UPDATE SET public = false;
CREATE POLICY historico_whaticket_le_quem_ve_a_conversa ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'whaticket-historico' AND public.historico_pode_abrir_arquivo(name));

REVOKE ALL ON FUNCTION public.historico_nao_se_apaga(), public.historico_contato_nao_anonimiza(), public.historico_distribui_ao_voltar(),
  public.historico_ligar_conversas(uuid, uuid, jsonb), public.historico_gravar_lote(uuid, jsonb, jsonb),
  public.historico_da_conversa(uuid, timestamptz, integer, uuid, integer), public.historico_pode_abrir_arquivo(text),
  public.historico_arquivos_do_contato(uuid, timestamptz, uuid, integer), public.historico_contar_arquivos(uuid),
  public.historico_buscar(text, text, boolean, timestamptz, text[], integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.historico_ligar_conversas(uuid, uuid, jsonb), public.historico_gravar_lote(uuid, jsonb, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.historico_da_conversa(uuid, timestamptz, integer, uuid, integer), public.historico_pode_abrir_arquivo(text),
  public.historico_arquivos_do_contato(uuid, timestamptz, uuid, integer), public.historico_contar_arquivos(uuid),
  public.historico_buscar(text, text, boolean, timestamptz, text[], integer) TO authenticated;

RESET lock_timeout;
