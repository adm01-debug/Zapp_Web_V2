CREATE OR REPLACE FUNCTION public.talkx_contato_do_singu(p_singu_contato_id text, p_singu_empresa_id text)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with por_contato as (
    select l.zapp_contact_id
      from public.crm_contact_links l
     where nullif(btrim(coalesce(p_singu_contato_id, '')), '') is not null
       and l.external_contact_id = btrim(p_singu_contato_id)
     order by l.verified_at desc nulls last, l.linked_at desc
     limit 1
  ),
  por_empresa as (
    select (array_agg(distinct l.zapp_contact_id))[1] as zapp_contact_id
      from public.crm_contact_links l
     where nullif(btrim(coalesce(p_singu_empresa_id, '')), '') is not null
       and l.external_company_id = btrim(p_singu_empresa_id)
    having count(distinct l.zapp_contact_id) = 1
  )
  select coalesce((select zapp_contact_id from por_contato),
                  (select zapp_contact_id from por_empresa));
$function$
