CREATE OR REPLACE FUNCTION public.zapp_limpar_sinal_ao_reabrir()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- So o NEW: a marca e coluna desta mesma linha, entao basta reescreve-la na
  -- atualizacao que esta acontecendo. UPDATE em public.contacts aqui seria
  -- reentrante (o proprio gatilho dispara em toda atualizacao da tabela).
  new.zapp_ultimo_sinal_em := null;
  return new;
end;
$function$
