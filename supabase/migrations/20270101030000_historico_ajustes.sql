-- Ajustes do histórico, à parte, sem alterar nem apagar nenhuma mensagem gravada.
-- Cada ajuste diz o motivo e pode ser retirado. Mensagem oculta sai da conversa, da busca, da galeria e da abertura de
-- arquivo, e continua no banco. As funções da tela mantêm a assinatura.

SET lock_timeout = '3s';

CREATE TABLE IF NOT EXISTS public.historico_ajustes (  -- o desfazer preserva a tabela quando há ajustes
  mensagem_id uuid PRIMARY KEY REFERENCES public.mensagens_historico(id) ON DELETE RESTRICT,
  oculta boolean NOT NULL DEFAULT false,
  apagada boolean NOT NULL DEFAULT false,         -- o autor apagou no WhatsApp
  sem_remetente boolean NOT NULL DEFAULT false,   -- a fonte não diz quem enviou
  motivo text NOT NULL CHECK (btrim(motivo) <> ''),
  criado_em timestamptz NOT NULL DEFAULT now(),
  CHECK (oculta OR apagada OR sem_remetente)
);
COMMENT ON TABLE public.historico_ajustes IS 'Correções sobre mensagens do histórico. A mensagem original nunca muda; retirar a linha desfaz o ajuste.';
ALTER TABLE public.historico_ajustes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.historico_ajustes FROM PUBLIC, anon, authenticated, service_role;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zapp_agente_leitura') THEN
    REVOKE ALL ON public.historico_ajustes FROM zapp_agente_leitura;
  END IF;
END
$$;
GRANT SELECT, INSERT ON public.historico_ajustes TO service_role;

CREATE OR REPLACE FUNCTION public.historico_da_conversa(p_contact_id uuid, p_antes_de timestamptz DEFAULT NULL,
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
    CASE WHEN a.enviado_em IS NOT NULL THEN a.caminho END, a.mimetype, a.bytes, m.aviso, m.nota_interna, m.apagada OR coalesce(j.apagada, false), m.possivel_repetida,
    CASE WHEN x.mensagem_id IS NULL AND r.reacoes IS NULL AND j.sem_remetente IS NOT TRUE THEN m.dados
      ELSE coalesce(m.dados, '{}'::jsonb) || jsonb_build_object('complemento', jsonb_strip_nulls(jsonb_build_object(
        'citada_id', x.citada_id, 'citada_texto', x.citada_texto, 'citada_autor', x.citada_autor, 'nome_arquivo', x.nome_arquivo,
        'texto', x.texto_recuperado, 'reacoes', r.reacoes, 'sem_remetente', CASE WHEN j.sem_remetente THEN true END))) END
  FROM public.historico_conversas h
  JOIN public.mensagens_historico m ON m.conversa_id = h.id
  LEFT JOIN public.historico_complementos x ON x.mensagem_id = m.id
  LEFT JOIN public.historico_ajustes j ON j.mensagem_id = m.id
  LEFT JOIN public.historico_arquivos a ON a.sha256 = coalesce(m.arquivo_sha256, x.arquivo_sha256)
  LEFT JOIN LATERAL (SELECT jsonb_agg(jsonb_build_object('emoji', e.emoji, 'equipe', e.da_equipe) ORDER BY e.reagiu_em, e.da_equipe) AS reacoes
    FROM public.historico_reacoes e WHERE e.mensagem_id = m.id) r ON true
  WHERE h.contact_id = p_contact_id AND (m.message_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.messages z WHERE z.id = m.message_id AND z.anonymized_at IS NULL))
    AND j.oculta IS NOT TRUE
    AND (p_antes_de IS NULL OR (m.criada_em, m.ordem, m.id) <
      (p_antes_de, coalesce(p_antes_ordem, 0), coalesce(p_antes_id, '00000000-0000-0000-0000-000000000000'::uuid)))
  ORDER BY m.criada_em DESC, m.ordem DESC, m.id DESC
  LIMIT least(greatest(coalesce(p_limite, 50), 1), 200);
END;
$function$;

CREATE OR REPLACE FUNCTION public.historico_da_conversa_sem_contato(p_conversa_id uuid, p_antes_de timestamptz DEFAULT NULL,
  p_antes_ordem integer DEFAULT NULL, p_antes_id uuid DEFAULT NULL, p_limite integer DEFAULT 50)
RETURNS TABLE (id uuid, criada_em timestamptz, ordem integer, autor text, atendente_nome text, atendente_codigo text, tipo text,
  conteudo text, arquivo_caminho text, arquivo_mimetype text, arquivo_bytes bigint, aviso text, nota_interna boolean,
  apagada boolean, possivel_repetida boolean, dados jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
#variable_conflict use_column
BEGIN
  IF public.is_admin_or_supervisor(auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'só administrador ou supervisor' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT m.id, m.criada_em, m.ordem, m.autor, m.atendente_nome, m.atendente_codigo, m.tipo, m.conteudo,
    CASE WHEN a.enviado_em IS NOT NULL THEN a.caminho END, a.mimetype, a.bytes, m.aviso, m.nota_interna, m.apagada OR coalesce(j.apagada, false), m.possivel_repetida,
    CASE WHEN x.mensagem_id IS NULL AND r.reacoes IS NULL AND j.sem_remetente IS NOT TRUE THEN m.dados
      ELSE coalesce(m.dados, '{}'::jsonb) || jsonb_build_object('complemento', jsonb_strip_nulls(jsonb_build_object(
        'citada_id', x.citada_id, 'citada_texto', x.citada_texto, 'citada_autor', x.citada_autor, 'nome_arquivo', x.nome_arquivo,
        'texto', x.texto_recuperado, 'reacoes', r.reacoes, 'sem_remetente', CASE WHEN j.sem_remetente THEN true END))) END
  FROM public.historico_conversas h
  JOIN public.mensagens_historico m ON m.conversa_id = h.id
  LEFT JOIN public.historico_complementos x ON x.mensagem_id = m.id
  LEFT JOIN public.historico_ajustes j ON j.mensagem_id = m.id
  LEFT JOIN public.historico_arquivos a ON a.sha256 = coalesce(m.arquivo_sha256, x.arquivo_sha256)
  LEFT JOIN LATERAL (SELECT jsonb_agg(jsonb_build_object('emoji', e.emoji, 'equipe', e.da_equipe) ORDER BY e.reagiu_em, e.da_equipe) AS reacoes
    FROM public.historico_reacoes e WHERE e.mensagem_id = m.id) r ON true
  WHERE h.id = p_conversa_id AND h.contact_id IS NULL
    AND j.oculta IS NOT TRUE
    AND (p_antes_de IS NULL OR (m.criada_em, m.ordem, m.id) <
      (p_antes_de, coalesce(p_antes_ordem, 0), coalesce(p_antes_id, '00000000-0000-0000-0000-000000000000'::uuid)))
  ORDER BY m.criada_em DESC, m.ordem DESC, m.id DESC
  LIMIT least(greatest(coalesce(p_limite, 50), 1), 200);
END;
$function$;

CREATE OR REPLACE FUNCTION public.historico_sem_contato()
RETURNS TABLE (id uuid, nome text, telefone text, grupo boolean, motivo text, mensagens bigint, ultima timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
#variable_conflict use_column
BEGIN
  IF public.is_admin_or_supervisor(auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'só administrador ou supervisor' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT h.id, h.nome, h.telefone, h.grupo, h.motivo, r.n, r.ultima
  FROM public.historico_conversas h
  CROSS JOIN LATERAL (SELECT count(*) AS n, max(m.criada_em) AS ultima FROM public.mensagens_historico m WHERE m.conversa_id = h.id
    AND NOT EXISTS (SELECT 1 FROM public.historico_ajustes j WHERE j.mensagem_id = m.id AND j.oculta)) r
  WHERE h.contact_id IS NULL AND r.n > 0
  ORDER BY r.ultima DESC NULLS LAST, h.id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.historico_arquivos_do_contato(p_contact_id uuid, p_antes_de timestamptz DEFAULT NULL, p_antes_id uuid DEFAULT NULL,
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
    AND NOT EXISTS (SELECT 1 FROM public.historico_ajustes j WHERE j.mensagem_id = m.id AND j.oculta)
    AND (p_antes_de IS NULL OR (m.criada_em, m.id) < (p_antes_de, coalesce(p_antes_id, '00000000-0000-0000-0000-000000000000'::uuid)))
  ORDER BY m.criada_em DESC, m.id DESC
  LIMIT least(greatest(coalesce(p_limite, 60), 1), 200);
END;
$function$;

CREATE OR REPLACE FUNCTION public.historico_contar_arquivos(p_contact_id uuid)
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
    AND NOT EXISTS (SELECT 1 FROM public.historico_ajustes j WHERE j.mensagem_id = m.id AND j.oculta)
  GROUP BY m.tipo;
END;
$function$;

CREATE OR REPLACE FUNCTION public.historico_buscar(p_termo text, p_tipo text DEFAULT NULL, p_so_links boolean DEFAULT false,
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
    AND NOT EXISTS (SELECT 1 FROM public.historico_ajustes j WHERE j.mensagem_id = m.id AND j.oculta)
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

CREATE OR REPLACE FUNCTION public.historico_pode_abrir_arquivo(p_caminho text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.historico_arquivos a
    JOIN public.mensagens_historico m ON m.arquivo_sha256 = a.sha256
      OR m.id IN (SELECT x.mensagem_id FROM public.historico_complementos x WHERE x.arquivo_sha256 = a.sha256)
    JOIN public.historico_conversas h ON h.id = m.conversa_id
    WHERE a.caminho = p_caminho AND NOT EXISTS (SELECT 1 FROM public.historico_ajustes j WHERE j.mensagem_id = m.id AND j.oculta) AND CASE WHEN h.contact_id IS NULL THEN public.is_admin_or_supervisor(auth.uid())
      ELSE public.is_contact_visible_to_user(h.contact_id, auth.uid()) END);
$function$;

RESET lock_timeout;
