CREATE OR REPLACE FUNCTION public.purge_contacts(p_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- Recusa SEMPRE, sem escrever em nenhuma tabela. A lixeira é histórico, não fila de
  -- exclusão: contato excluído fica guardado e pode ser restaurado por restore_contacts().
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  RAISE EXCEPTION 'O expurgo definitivo da lixeira está desligado: contatos excluídos ficam guardados para sempre e podem ser restaurados.'
    USING ERRCODE = 'feature_not_supported';
END;
$function$
