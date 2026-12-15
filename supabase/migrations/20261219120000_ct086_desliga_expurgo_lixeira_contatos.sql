CREATE OR REPLACE FUNCTION public.contact_trash_purge_after(p_deleted_at timestamptz)
RETURNS timestamptz
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
  -- CT-086 (decisao do dono, 15/12/2026): o contato fica guardado, nao existe mais
  -- prazo de expurgo. A funcao continua existindo para nao quebrar contrato de leitura
  -- (contacts_trash devolve purge_after/days_left), mas nunca devolve data.
  SELECT NULL::timestamptz;
$function$;

COMMENT ON FUNCTION public.contact_trash_purge_after(timestamptz) IS
  'CT-086: expurgo DESLIGADO por decisao do dono (nada e apagado). Sempre NULL - nao ha prazo de retencao a cumprir na lixeira de contatos.';

CREATE OR REPLACE FUNCTION public.purge_contacts(p_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- CT-086: recusa SEMPRE. A decisao do dono e guardar tudo: a lixeira e historico,
  -- nao fila de exclusao. Nenhuma linha de contacts ou copilot_* e apagada por aqui.
  IF coalesce(current_setting('app.contact_trash_purge', true), 'off') = 'on' THEN
    RAISE EXCEPTION 'CT-086: o expurgo definitivo da lixeira de contatos esta desligado por decisao do dono; nenhum contato e apagado.'
      USING ERRCODE = 'feature_not_supported';
  END IF;

  RAISE EXCEPTION 'O expurgo definitivo da lixeira esta desligado: contatos excluidos ficam guardados para sempre e podem ser restaurados.'
    USING ERRCODE = 'feature_not_supported';
END;
$function$;

COMMENT ON FUNCTION public.purge_contacts(uuid[]) IS
  'CT-086: DESLIGADA por decisao do dono - recusa sempre (feature_not_supported). Nenhum contato e apagado; use restore_contacts.';

REVOKE EXECUTE ON FUNCTION public.purge_contacts(uuid[]) FROM anon;
REVOKE EXECUTE ON FUNCTION public.contact_trash_purge_after(timestamptz) FROM anon;