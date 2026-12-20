CREATE OR REPLACE FUNCTION public.external_sync_colaborador(p_dp_colaborador_id text, p_email text, p_full_name text, p_phone_e164 text, p_active boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_fone text;
begin
  if p_dp_colaborador_id is null or length(btrim(p_dp_colaborador_id)) = 0 then
    return;
  end if;
  if p_email is null or length(btrim(p_email)) = 0 then
    return;
  end if;
  if to_regclass('public.external_collaborators') is null then
    return;
  end if;

  -- Regra do dono do dado: sem telefone o destinatario e pulado, nunca inferido
  -- do e-mail. 10/11 digitos (DDD + numero) recebem o DDI 55; fora de 12..15 fica nulo.
  v_fone := nullif(regexp_replace(coalesce(p_phone_e164, ''), '[^0-9]', '', 'g'), '');
  if v_fone is not null and length(v_fone) in (10, 11) then
    v_fone := '55' || v_fone;
  end if;
  if v_fone is not null and v_fone !~ '^[0-9]{12,15}$' then
    v_fone := null;
  end if;

  -- E-mail ja usado por OUTRO colaborador (unique em lower(email)): mantem o e-mail
  -- que ja estava naquela linha em vez de quebrar o lote inteiro do evento.
  begin
    insert into public.external_collaborators as c
      (dp_colaborador_id, email, full_name, phone_e164, active, source, synced_at, updated_at)
    values
      (btrim(p_dp_colaborador_id), lower(btrim(p_email)), p_full_name, v_fone,
       coalesce(p_active, true), 'departamento_pessoal', now(), now())
    on conflict (dp_colaborador_id) do update set
      email      = coalesce(excluded.email, c.email),
      full_name  = coalesce(excluded.full_name, c.full_name),
      -- telefone nunca e apagado por evento que veio sem ele (o recorte publico do
      -- DP nao leva telefone; o numero, quando existir, foi cadastrado por outra via)
      phone_e164 = coalesce(excluded.phone_e164, c.phone_e164),
      active     = excluded.active,
      synced_at  = now(),
      updated_at = now();
  exception when unique_violation then
    raise warning 'external_sync_colaborador: email % ja pertence a outro colaborador (dp=%)',
      lower(btrim(p_email)), p_dp_colaborador_id;
  end;
end;
$function$
