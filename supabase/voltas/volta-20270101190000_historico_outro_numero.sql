-- Desfaz a 20270101190000: a tela própria deixa de funcionar e os arquivos voltam à regra anterior.
-- A tabela só sai se estiver vazia; com linhas gravadas ela fica, e reaplicar a migration volta a usá-la.
BEGIN;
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
DROP FUNCTION IF EXISTS public.historico_outro_numero_lista();
DROP FUNCTION IF EXISTS public.historico_outro_numero_conversa(uuid, timestamptz, integer, uuid, integer);
DO $$
BEGIN
  LOCK TABLE public.historico_outro_numero IN ACCESS EXCLUSIVE MODE;
  IF NOT EXISTS (SELECT 1 FROM public.historico_outro_numero) THEN
    DROP TABLE public.historico_outro_numero;
  ELSE
    RAISE NOTICE 'historico_outro_numero mantida: tem linhas gravadas';
  END IF;
END
$$;
COMMIT;
