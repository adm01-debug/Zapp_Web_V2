-- talkx_v4_x037_projecao_atributos_crm
-- Rollback: ALTER TABLE public.talkx_contact_attributes DROP COLUMN IF EXISTS company, ...;
--   DROP FUNCTION IF EXISTS public.talkx_contact_attributes_batch(uuid[]);
--
-- marcador interno (o teste de banco procura por ele; sobrevive ao rename do --nova):
--   talkx_v4_x037_projecao_atributos_crm
--
-- X037 · Fase 4 (Tela dados · camada banco · DDL: sim) — a projeção
-- `public.talkx_contact_attributes` passa a guardar TUDO que o Talk X pergunta sobre o
-- contato comercial num lugar só: empresa, cidade, UF, vendedor, estágio, compra, ticket
-- e RFM. O critério de aceite do item é literalmente "Empresa, cidade, UF, vendedor,
-- estágio, compra, ticket, RFM num lugar".
--
-- Defeito (conferido no código antes desta migration):
--   a 20261009032406 criou a projeção só com as colunas de compra/RFM (X040) e registrou
--   por escrito que "as colunas de CRM entram por ALTER nas ondas de banco". Nenhuma onda
--   rodou: `grep talkx_contact_attributes` só encontrava o arquivo da X040, então quem
--   filtrava por empresa/cidade/UF/vendedor/estágio caía em `contacts` (sem índice para
--   isso) ou no mock, que devolvia zero.
--
-- Por que colunas COPIADAS e não JOIN:
--   o Talk X monta a audiência em lote, fora do caminho de leitura por contato; copiar
--   empresa/cidade/UF/vendedor/estágio para a projeção permite filtrar por essas colunas
--   direto nos índices da própria tabela, sem varrer `contacts` a cada consulta. A cópia é
--   atualizada pela X038 (lotes a partir do CRM 360) e por trigger em `contacts`, para não
--   ficar defasada quando alguém edita o contato pela tela do CRM.
--
-- Compatibilidade: tudo ADITIVO (ADD COLUMN IF NOT EXISTS), então roda sobre a tabela da
--   X040 sem tocar no que já existe e não quebra a RPC de recomputo.

-- ---------------------------------------------------------------------------
-- (1) Colunas de CRM na projeção — o que o Talk X filtra sobre o contato comercial.
--     company/city/state: vêm de public.contacts (espelho local do CRM).
--     owner_id/seller_name: vendedor responsável (contacts.assigned_to -> profiles.name).
--     relationship_stage/relationship_score/crm_sentiment/lead_source: campos que o
--       contrato do CRM externo expõe (supabase/functions/_shared/crm-integration-contract.ts,
--       MUTABLE_FIELDS.contacts) — a X038 os traz para cá.
-- ---------------------------------------------------------------------------
ALTER TABLE public.talkx_contact_attributes ADD COLUMN IF NOT EXISTS company text;
ALTER TABLE public.talkx_contact_attributes ADD COLUMN IF NOT EXISTS city text;
ALTER TABLE public.talkx_contact_attributes ADD COLUMN IF NOT EXISTS state text;
ALTER TABLE public.talkx_contact_attributes ADD COLUMN IF NOT EXISTS owner_id uuid;
ALTER TABLE public.talkx_contact_attributes ADD COLUMN IF NOT EXISTS seller_name text;
ALTER TABLE public.talkx_contact_attributes ADD COLUMN IF NOT EXISTS relationship_stage text;
ALTER TABLE public.talkx_contact_attributes ADD COLUMN IF NOT EXISTS relationship_score integer;
ALTER TABLE public.talkx_contact_attributes ADD COLUMN IF NOT EXISTS crm_sentiment text;
ALTER TABLE public.talkx_contact_attributes ADD COLUMN IF NOT EXISTS lead_source text;
ALTER TABLE public.talkx_contact_attributes ADD COLUMN IF NOT EXISTS crm_synced_at timestamptz;

-- Índices dos filtros comerciais que o Talk X usa na audiência.
CREATE INDEX IF NOT EXISTS talkx_contact_attributes_company_idx
  ON public.talkx_contact_attributes (company);
CREATE INDEX IF NOT EXISTS talkx_contact_attributes_state_city_idx
  ON public.talkx_contact_attributes (state, city);
CREATE INDEX IF NOT EXISTS talkx_contact_attributes_owner_idx
  ON public.talkx_contact_attributes (owner_id);
CREATE INDEX IF NOT EXISTS talkx_contact_attributes_stage_idx
  ON public.talkx_contact_attributes (relationship_stage);

COMMENT ON COLUMN public.talkx_contact_attributes.company IS
  'X037 · empresa do contato, copiada de contacts.company (ver trigger em (2)).';
COMMENT ON COLUMN public.talkx_contact_attributes.seller_name IS
  'X037 · nome do vendedor responsável, copiado de profiles.name via contacts.assigned_to.';
COMMENT ON COLUMN public.talkx_contact_attributes.relationship_stage IS
  'X037/X038 · estágio do relacionamento vindo do CRM 360; NULL enquanto o contato não foi sincronizado.';
COMMENT ON COLUMN public.talkx_contact_attributes.crm_synced_at IS
  'X037/X038 · quando os campos de CRM desta linha foram atualizados pela última vez.';

-- ---------------------------------------------------------------------------
-- (2) Espelho automático: `contacts` mudou -> projeção acompanha.
--     Sem isso a coluna copiada envelhece: quem edita empresa/cidade/UF/vendedor pela tela
--     do CRM 360 veria o filtro do Talk X desatualizado até o próximo lote da X038.
--     Só toca em coluna de espelho; nunca nas de compra/RFM (essas são da X040).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.talkx_sync_contact_attribute_mirror()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_seller text;
BEGIN
  SELECT p.name INTO v_seller FROM public.profiles p WHERE p.id = NEW.assigned_to;

  INSERT INTO public.talkx_contact_attributes AS t (contact_id, company, city, state, owner_id, seller_name, lead_source)
  VALUES (NEW.id, NEW.company, NEW.city, NEW.state, NEW.assigned_to, v_seller, NEW.lead_origin)
  ON CONFLICT (contact_id) DO UPDATE
    SET company = EXCLUDED.company,
        city = EXCLUDED.city,
        state = EXCLUDED.state,
        owner_id = EXCLUDED.owner_id,
        seller_name = EXCLUDED.seller_name,
        lead_source = EXCLUDED.lead_source,
        updated_at = now()
    WHERE ROW(t.company, t.city, t.state, t.owner_id, t.seller_name, t.lead_source)
      IS DISTINCT FROM ROW(EXCLUDED.company, EXCLUDED.city, EXCLUDED.state,
                           EXCLUDED.owner_id, EXCLUDED.seller_name, EXCLUDED.lead_source);
  RETURN NEW;
END
$fn$;

COMMENT ON FUNCTION public.talkx_sync_contact_attribute_mirror() IS
  'X037 · mantém a projeção talkx_contact_attributes em dia com empresa/cidade/UF/vendedor do contato.';

DROP TRIGGER IF EXISTS talkx_contact_attr_mirror_ins ON public.contacts;
CREATE TRIGGER talkx_contact_attr_mirror_ins
  AFTER INSERT ON public.contacts
  FOR EACH ROW EXECUTE FUNCTION public.talkx_sync_contact_attribute_mirror();

DROP TRIGGER IF EXISTS talkx_contact_attr_mirror_upd ON public.contacts;
CREATE TRIGGER talkx_contact_attr_mirror_upd
  AFTER UPDATE OF company, city, state, assigned_to, lead_origin ON public.contacts
  FOR EACH ROW EXECUTE FUNCTION public.talkx_sync_contact_attribute_mirror();

REVOKE ALL ON FUNCTION public.talkx_sync_contact_attribute_mirror() FROM PUBLIC, anon, authenticated;

-- Vendedor também muda quando o perfil é renomeado.
CREATE OR REPLACE FUNCTION public.talkx_sync_seller_name_on_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
BEGIN
  IF NEW.name IS DISTINCT FROM OLD.name THEN
    UPDATE public.talkx_contact_attributes
       SET seller_name = NEW.name, updated_at = now()
     WHERE owner_id = NEW.id
       AND seller_name IS DISTINCT FROM NEW.name;
  END IF;
  RETURN NEW;
END
$fn$;

DROP TRIGGER IF EXISTS talkx_seller_name_on_profile_upd ON public.profiles;
CREATE TRIGGER talkx_seller_name_on_profile_upd
  AFTER UPDATE OF name ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.talkx_sync_seller_name_on_profile();

REVOKE ALL ON FUNCTION public.talkx_sync_seller_name_on_profile() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- (3) Backfill: quem já está em `contacts` entra na projeção de uma vez.
--     Idempotente (ON CONFLICT DO NOTHING na inserção; UPDATE só onde o espelho diverge).
-- ---------------------------------------------------------------------------
INSERT INTO public.talkx_contact_attributes (contact_id, company, city, state, owner_id, seller_name, lead_source)
SELECT c.id, c.company, c.city, c.state, c.assigned_to, p.name, c.lead_origin
  FROM public.contacts c
  LEFT JOIN public.profiles p ON p.id = c.assigned_to
 WHERE c.deleted_at IS NULL
ON CONFLICT (contact_id) DO NOTHING;

UPDATE public.talkx_contact_attributes t
   SET company = c.company,
       city = c.city,
       state = c.state,
       owner_id = c.assigned_to,
       seller_name = p.name,
       lead_source = c.lead_origin,
       updated_at = now()
  FROM public.contacts c
  LEFT JOIN public.profiles p ON p.id = c.assigned_to
 WHERE t.contact_id = c.id
   AND c.deleted_at IS NULL
   AND ROW(t.company, t.city, t.state, t.owner_id, t.seller_name, t.lead_source)
       IS DISTINCT FROM ROW(c.company, c.city, c.state, c.assigned_to, p.name, c.lead_origin);

-- ---------------------------------------------------------------------------
-- (4) Leitura em lote para o Talk X (a audiência pergunta de vários contatos de uma vez).
--     Respeita as MESMAS regras da policy: admin/supervisor veem tudo, o resto só o
--     contato visível. SECURITY INVOKER de propósito — quem chama é `authenticated` e a RLS
--     da tabela continua valendo; assim a RPC não vira porta dos fundos.
--     p_contact_ids NULL ou vazio = todos os contatos visíveis ao usuário.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.talkx_contact_attributes_batch(p_contact_ids uuid[] DEFAULT NULL)
RETURNS TABLE (
  contact_id uuid,
  company text,
  city text,
  state text,
  owner_id uuid,
  seller_name text,
  relationship_stage text,
  relationship_score integer,
  crm_sentiment text,
  lead_source text,
  last_purchase_at timestamptz,
  orders_count integer,
  total_spent numeric,
  avg_ticket numeric,
  rfm_recency_days integer,
  rfm_frequency integer,
  rfm_monetary integer,
  rfm_segment text,
  updated_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $fn$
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
$fn$;

COMMENT ON FUNCTION public.talkx_contact_attributes_batch(uuid[]) IS
  'X037 · lê a projeção comercial de vários contatos numa consulta; respeita a RLS da tabela.';

REVOKE ALL ON FUNCTION public.talkx_contact_attributes_batch(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.talkx_contact_attributes_batch(uuid[]) TO authenticated, service_role;
