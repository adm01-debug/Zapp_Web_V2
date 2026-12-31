CREATE OR REPLACE FUNCTION public.historico_ligar_conversas(p_carga uuid, p_conexao uuid, p_conversas jsonb)
 RETURNS TABLE(id uuid, contact_id uuid, situacao text, motivo text)
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$
