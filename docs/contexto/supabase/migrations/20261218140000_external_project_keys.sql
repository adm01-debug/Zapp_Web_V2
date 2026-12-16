CREATE TABLE IF NOT EXISTS public.external_project_keys (
  project text PRIMARY KEY REFERENCES public.external_projects (slug)
    ON UPDATE CASCADE ON DELETE CASCADE,
  api_key_hash text NOT NULL CHECK (api_key_hash ~ '^[0-9a-f]{64}$'),
  active boolean NOT NULL DEFAULT true,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
)

CREATE UNIQUE INDEX IF NOT EXISTS external_project_keys_hash_key
  ON public.external_project_keys (api_key_hash)

ALTER TABLE public.external_project_keys ENABLE ROW LEVEL SECURITY

REVOKE ALL ON public.external_project_keys FROM anon

GRANT SELECT ON public.external_project_keys TO authenticated

GRANT ALL ON public.external_project_keys TO service_role

DROP POLICY IF EXISTS external_project_keys_admin_read ON public.external_project_keys

CREATE POLICY external_project_keys_admin_read ON public.external_project_keys
  FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()))

COMMENT ON TABLE public.external_project_keys IS
  'Chave por sistema para o canal externo do Zapp; so o hash sha256 fica guardado.'

COMMENT ON COLUMN public.external_project_keys.api_key_hash IS
  'sha256 hex da chave enviada em x-cron-secret; a chave em claro nao existe no banco.'
