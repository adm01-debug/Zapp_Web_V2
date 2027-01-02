-- Abrir arquivo do histórico sem varrer a tabela de mensagens: duas buscas por índice no lugar de um OR na junção.
-- As condições de acesso são as mesmas da 20270101210000; muda só o caminho da consulta.

CREATE OR REPLACE FUNCTION public.historico_pode_abrir_arquivo(p_caminho text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
  SELECT EXISTS (
    SELECT 1 FROM (
      SELECT m.id, m.conversa_id FROM public.historico_arquivos a
      JOIN public.mensagens_historico m ON m.arquivo_sha256 = a.sha256
      WHERE a.caminho = p_caminho
      UNION ALL
      SELECT m.id, m.conversa_id FROM public.historico_arquivos a
      JOIN public.historico_complementos x ON x.arquivo_sha256 = a.sha256
      JOIN public.mensagens_historico m ON m.id = x.mensagem_id
      WHERE a.caminho = p_caminho
    ) m
    JOIN public.historico_conversas h ON h.id = m.conversa_id
    WHERE (EXISTS (SELECT 1 FROM public.historico_outro_numero o WHERE o.mensagem_id = m.id)
        AND public.is_admin_or_supervisor(auth.uid()))
      OR (NOT EXISTS (SELECT 1 FROM public.historico_ajustes j WHERE j.mensagem_id = m.id AND j.oculta)
        AND CASE WHEN h.contact_id IS NULL THEN public.is_admin_or_supervisor(auth.uid())
          ELSE public.is_contact_visible_to_user(h.contact_id, auth.uid()) END));
$function$;
