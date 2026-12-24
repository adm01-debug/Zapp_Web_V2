-- E010 ? Mesclar contatos sem apagar dados do secund?rio.
--
-- CAUSA MEDIDA (etapa E010 de docs/plans/PLANO_PENDENCIAS_300_ETAPAS_2026-12-23.md,
-- sobre a vers?o viva em 20261114120500_merge_contacts_phone_secundario_unique.sql:132):
--   1. `DELETE FROM public.contacts WHERE id = ANY(v_secondary_ids)` apagava o secund?rio
--      em definitivo. O telefone dele sa?a do banco ? mensagem que chegasse depois desse
--      n?mero criava um contato novo em vez de cair no principal.
--   2. O principal recebia SOMENTE `p_merged_fields` (o que o usu?rio escolheu na tela
--      ContactMergeDialog). Campo que s? o secund?rio tinha ? e-mail, empresa, cargo,
--      apelido ? desaparecia sem volta.
--
-- O QUE ESTA MIGRATION FAZ (mesma assinatura, mesmas regras de permiss?o):
--   a) `contacts.merged_into_id` e `contacts.merged_at` (soft delete de mesclagem). O
--      secund?rio fica no banco com `deleted_at`, `merged_into_id` e `merged_at`.
--   b) `public.contact_merge_phone_history`: telefone original de cada secund?rio, para a
--      mensagem recebida do n?mero antigo cair no principal.
--   c) `public.contact_merge_audit`: trilha recuper?vel (snapshot jsonb do secund?rio,
--      telefone, ator, data) com RLS ? s? admin/supervisor l?; escrita s? pela RPC.
--   d) `merge_contacts_atomic` preenche s? os campos VAZIOS do principal com os do
--      secund?rio (o escolhido em `p_merged_fields` continua vencendo) e troca o DELETE
--      por soft delete.
--   e) `restore_contacts` recusa (P0001) contato mesclado: ele n?o volta como contato
--      solto, porque o telefone j? foi reaproveitado pelo principal.
--   f) `merge_contacts_atomic` grava o telefone no principal DEPOIS de liberar o valor
--      (soft delete do secund?rio + telefone dele guardado na hist?ria), o que mant?m o
--      comportamento da 20261114120500 para `contacts_phone_key` (UNIQUE NOT DEFERRABLE).
--
-- Rollback (volta ao estado anterior a esta migration):
--   ALTER TABLE public.contacts DROP COLUMN IF EXISTS merged_at, DROP COLUMN IF EXISTS merged_into_id;
--   DROP TABLE IF EXISTS public.contact_merge_audit;
--   DROP TABLE IF EXISTS public.contact_merge_phone_history;
--   reaplicar `restore_contacts` de 20261213173000_ct086_lixeira_de_contatos.sql e
--   `merge_contacts_atomic` de 20261114120500_merge_contacts_phone_secundario_unique.sql.
--
-- Classe: contrato (DDL aditivo + CREATE OR REPLACE de fun??o). Regra 8: PR com o dono.

ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS merged_into_id uuid,
  ADD COLUMN IF NOT EXISTS merged_at timestamptz;

DO $do$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.contacts'::regclass
      AND conname = 'contacts_merged_into_id_fkey'
  ) THEN
    ALTER TABLE public.contacts
      ADD CONSTRAINT contacts_merged_into_id_fkey
      FOREIGN KEY (merged_into_id) REFERENCES public.contacts(id) ON DELETE SET NULL;
  END IF;
END;
$do$;

-- Secund?rio mesclado n?o aparece em lista de contato ativo.
CREATE INDEX IF NOT EXISTS idx_contacts_merged_into_id
  ON public.contacts (merged_into_id)
  WHERE merged_into_id IS NOT NULL;

COMMENT ON COLUMN public.contacts.merged_into_id IS
  'E010: contato principal para onde este foi mesclado. Preenchido junto com deleted_at; o registro nunca e apagado.';
COMMENT ON COLUMN public.contacts.merged_at IS
  'E010: quando a mesclagem aconteceu (mesmo instante do deleted_at do secundario).';

CREATE TABLE IF NOT EXISTS public.contact_merge_phone_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  primary_contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  phone text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.contact_merge_phone_history IS
  'E010: telefone original de cada contato secundario mesclado. Mensagem recebida do numero antigo e resolvida para primary_contact_id.';

CREATE INDEX IF NOT EXISTS idx_contact_merge_phone_history_phone
  ON public.contact_merge_phone_history (phone);
CREATE INDEX IF NOT EXISTS idx_contact_merge_phone_history_primary
  ON public.contact_merge_phone_history (primary_contact_id);

ALTER TABLE public.contact_merge_phone_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS contact_merge_phone_history_admin_read ON public.contact_merge_phone_history;
CREATE POLICY contact_merge_phone_history_admin_read
  ON public.contact_merge_phone_history
  FOR SELECT
  TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));

REVOKE ALL ON public.contact_merge_phone_history FROM PUBLIC, anon;
GRANT SELECT ON public.contact_merge_phone_history TO authenticated;
GRANT ALL ON public.contact_merge_phone_history TO service_role;

CREATE TABLE IF NOT EXISTS public.contact_merge_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  primary_contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  secondary_contact_id uuid NOT NULL,
  primary_phone_before text,
  secondary_snapshot jsonb NOT NULL,
  merged_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  moved_relations bigint NOT NULL DEFAULT 0,
  actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.contact_merge_audit IS
  'E010: trilha recuperavel de cada mesclagem (snapshot integral do secundario antes da mesclagem). Escrita so pela RPC merge_contacts_atomic.';

CREATE INDEX IF NOT EXISTS idx_contact_merge_audit_primary
  ON public.contact_merge_audit (primary_contact_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_contact_merge_audit_secondary
  ON public.contact_merge_audit (secondary_contact_id);

ALTER TABLE public.contact_merge_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS contact_merge_audit_admin_read ON public.contact_merge_audit;
CREATE POLICY contact_merge_audit_admin_read
  ON public.contact_merge_audit
  FOR SELECT
  TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));

REVOKE ALL ON public.contact_merge_audit FROM PUBLIC, anon;
GRANT SELECT ON public.contact_merge_audit TO authenticated;
GRANT ALL ON public.contact_merge_audit TO service_role;
