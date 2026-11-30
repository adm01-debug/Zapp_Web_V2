CREATE OR REPLACE FUNCTION public.talkx_contact_attributes_batch(p_contact_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS TABLE(contact_id uuid, company text, city text, state text, owner_id uuid, seller_name text, relationship_stage text, relationship_score integer, crm_sentiment text, lead_source text, last_purchase_at timestamp with time zone, orders_count integer, total_spent numeric, avg_ticket numeric, rfm_recency_days integer, rfm_frequency integer, rfm_monetary integer, rfm_segment text, updated_at timestamp with time zone)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT a.contact_id, a.company, a.city, a.state, a.owner_id, a.seller_name,
         a.relationship_stage, a.relationship_score, a.crm_sentiment, a.lead_source,
         a.last_purchase_at, a.orders_count, a.total_spent, a.avg_ticket,
         a.rfm_recency_days, a.rfm_frequency, a.rfm_monetary, a.rfm_segment,
         a.updated_at
    FROM public.talkx_contact_attributes a
   WHERE (p_contact_ids IS NULL OR cardinality(p_contact_ids) = 0 OR a.contact_id = ANY (p_contact_ids))
     AND (
       public.is_admin_or_supervisor(auth.uid())
       OR public.is_contact_visible_to_user(a.contact_id, auth.uid())
     )
   ORDER BY a.contact_id;
$function$
