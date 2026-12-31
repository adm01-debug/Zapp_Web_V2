CREATE OR REPLACE FUNCTION public.historico_gravar_lote(p_carga uuid, p_arquivos jsonb, p_mensagens jsonb)
 RETURNS TABLE(gravadas integer, ja_existiam integer)
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$
