-- Porta external-send-message: cadastro de sistemas, chave por sistema e espelho
-- do Departamento Pessoal.
--
-- Parte do que a 20261214120000 ja criou em producao e acrescenta, sem apagar
-- linha nenhuma:
--   external_projects       cadastro dos sistemas (desligar = ativo false)
--   external_project_keys   chave de cada sistema, so o hash (desligar = active false)
--   external_collaborators  colunas do espelho do DP
--   external_message_log    chave de repeticao por sistema e hora da tentativa
--
-- Idempotente: pode ser reaplicada.
--
-- Rollback (sem perda de linha; as colunas novas podem ficar):
--   alter table public.external_message_log drop constraint external_message_log_project_fk;
--   alter table public.external_channel_routing drop constraint external_channel_routing_project_fk;
--   alter table public.external_groups drop constraint external_groups_project_fk;
--   alter table public.external_collaborators drop constraint external_collaborators_project_fk;
--   republicar a versao anterior da funcao external-send-message.

-- 1. Cadastro dos sistemas -----------------------------------------------------

CREATE TABLE IF NOT EXISTS public.external_projects (
  slug text PRIMARY KEY,
  nome text NOT NULL,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT external_projects_slug_chk CHECK (slug ~ '^[a-z][a-z0-9_]{1,39}$')
);

COMMENT ON TABLE public.external_projects IS
  'Sistemas que podem usar a porta external-send-message. Desligar = ativo false; nada se apaga.';

-- DO NOTHING: reaplicar nunca religa nem renomeia o que ja foi ajustado.
INSERT INTO public.external_projects (slug, nome) VALUES
  ('promo_gifts',          'Promo Gifts V4'),
  ('promo_champions',      'Promo Champions V2.1'),
  ('promo_zapp',           'Zapp Web V2'),
  ('promo_supply',         'Promo Supply V2'),
  ('departamento_pessoal', 'Departamento Pessoal V3'),
  ('fator_x',              'Fator X'),
  ('singu',                'Singu V2'),
  ('lalamove',             'Lalamove V2'),
  ('promo_finance',        'Promo Finance V2'),
  ('loggi_flow',           'Loggi Flow V2'),
  ('brindes_sicoob',       'Brindes Sicoob V2'),
  ('fast_gravacoes',       'Fast Gravacoes V2'),
  ('task_gifts',           'Task Gifts V2'),
  ('promo_estoki',         'Estoki V2'),
  ('promo_design',         'Promo Design V2'),
  ('promo_ecossistema',    'Promo Ecossistema / Tarefas')
ON CONFLICT (slug) DO NOTHING;

-- 2. Chave de cada sistema -----------------------------------------------------

CREATE TABLE IF NOT EXISTS public.external_project_keys (
  project text PRIMARY KEY REFERENCES public.external_projects (slug)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  api_key_hash text NOT NULL CHECK (api_key_hash ~ '^[0-9a-f]{64}$'),
  active boolean NOT NULL DEFAULT true,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT external_project_keys_hash_key UNIQUE (api_key_hash)
);

COMMENT ON TABLE public.external_project_keys IS
  'Chave de cada sistema na porta external-send-message. Desligar = active false; trocar = novo hash.';
COMMENT ON COLUMN public.external_project_keys.api_key_hash IS
  'sha256 (hex) da chave enviada em x-cron-secret; a chave em claro nao existe no banco.';

-- 3. Acesso as tabelas novas ---------------------------------------------------
-- O privilegio padrao do schema concede mais do que o preciso: zera e concede so
-- o necessario. Ninguem tem DELETE, nem a service_role.

ALTER TABLE public.external_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_project_keys ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.external_projects FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON public.external_project_keys FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT, INSERT, UPDATE ON public.external_projects TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.external_project_keys TO service_role;

GRANT SELECT ON public.external_projects TO authenticated;
-- Sem a coluna do hash: a tela so precisa saber quem tem chave e se esta ligada.
GRANT SELECT (project, active, note, created_at, updated_at)
  ON public.external_project_keys TO authenticated;

DROP POLICY IF EXISTS external_projects_admin_read ON public.external_projects;
CREATE POLICY external_projects_admin_read ON public.external_projects
  FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));

DROP POLICY IF EXISTS external_project_keys_admin_read ON public.external_project_keys;
CREATE POLICY external_project_keys_admin_read ON public.external_project_keys
  FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));

-- 4. Espelho do Departamento Pessoal -------------------------------------------
-- A linha que vem do DP e identificada por dp_colaborador_id e nao pertence a um
-- sistema; as linhas que ja existem continuam como estao, por (project, email).

ALTER TABLE public.external_collaborators
  ADD COLUMN IF NOT EXISTS dp_colaborador_id text,
  ADD COLUMN IF NOT EXISTS source text,
  ADD COLUMN IF NOT EXISTS synced_at timestamptz;

ALTER TABLE public.external_collaborators ALTER COLUMN project DROP NOT NULL;

UPDATE public.external_collaborators SET source = 'cadastro_manual' WHERE source IS NULL;
ALTER TABLE public.external_collaborators ALTER COLUMN source SET DEFAULT 'cadastro_manual';
ALTER TABLE public.external_collaborators ALTER COLUMN source SET NOT NULL;

-- Sem WHERE: a funcao grava com ON CONFLICT (dp_colaborador_id), que nao enxerga
-- indice parcial. Linha sem id do DP nao conflita (NULL e distinto).
CREATE UNIQUE INDEX IF NOT EXISTS external_collaborators_dp_id_key
  ON public.external_collaborators (dp_colaborador_id);

ALTER TABLE public.external_collaborators
  DROP CONSTRAINT IF EXISTS external_collaborators_origem_chk;
ALTER TABLE public.external_collaborators
  ADD CONSTRAINT external_collaborators_origem_chk
  CHECK (project IS NOT NULL OR dp_colaborador_id IS NOT NULL);

COMMENT ON COLUMN public.external_collaborators.dp_colaborador_id IS
  'Id do colaborador no Departamento Pessoal (dono do dado). NULL = linha anterior ao espelho.';
COMMENT ON COLUMN public.external_collaborators.synced_at IS
  'Ultima sincronizacao recebida do Departamento Pessoal. NULL = nunca sincronizada.';

-- 5. Registro de envio -----------------------------------------------------------
-- request_id e escolhido por cada sistema: a repeticao passa a ser reconhecida
-- dentro do proprio sistema. claimed_at marca o inicio da tentativa atual.

ALTER TABLE public.external_message_log
  ADD COLUMN IF NOT EXISTS claimed_at timestamptz NOT NULL DEFAULT now();

COMMENT ON COLUMN public.external_message_log.claimed_at IS
  'Inicio da tentativa atual. Reabrir uma tentativa so vale para quem ainda le o mesmo valor.';

DO $mig$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.external_message_log'::regclass
      AND conname = 'external_message_log_project_request_recipient_key'
  ) THEN
    ALTER TABLE public.external_message_log
      ADD CONSTRAINT external_message_log_project_request_recipient_key
      UNIQUE (project, request_id, recipient_ref);
  END IF;
END
$mig$;

ALTER TABLE public.external_message_log
  DROP CONSTRAINT IF EXISTS external_message_log_request_recipient_key;

-- 6. O cadastro substitui a lista fixa de sistemas ---------------------------------
-- Sai o CHECK que so fala da coluna project, entra a referencia ao cadastro.

DO $mig$
DECLARE
  v_tabela text;
  v_check  text;
BEGIN
  FOREACH v_tabela IN ARRAY ARRAY[
    'external_collaborators',
    'external_groups',
    'external_channel_routing',
    'external_message_log'
  ] LOOP
    FOR v_check IN
      SELECT c.conname
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attname = 'project'
      WHERE c.conrelid = format('public.%I', v_tabela)::regclass
        AND c.contype = 'c'
        AND c.conkey = ARRAY[a.attnum]
    LOOP
      EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', v_tabela, v_check);
    END LOOP;

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = format('public.%I', v_tabela)::regclass
        AND conname = v_tabela || '_project_fk'
    ) THEN
      EXECUTE format(
        'ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (project) '
        'REFERENCES public.external_projects (slug) ON UPDATE CASCADE ON DELETE RESTRICT',
        v_tabela, v_tabela || '_project_fk'
      );
    END IF;
  END LOOP;
END
$mig$;

-- 7. Acesso as tabelas que ja existiam -------------------------------------------
-- Colaborador e registro de envio: so leitura para admin/supervisor (quem escreve e
-- a funcao). Grupo e rota: admin/supervisor le, cria e altera. Ninguem apaga:
-- desligar = active/enabled false.

REVOKE ALL ON public.external_collaborators FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.external_groups FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.external_channel_routing FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.external_message_log FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.external_collaborators TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.external_groups TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.external_channel_routing TO authenticated;
GRANT SELECT ON public.external_message_log TO authenticated;

DROP POLICY IF EXISTS external_collaborators_admin_all ON public.external_collaborators;
DROP POLICY IF EXISTS external_collaborators_admin_read ON public.external_collaborators;
CREATE POLICY external_collaborators_admin_read ON public.external_collaborators
  FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));

DROP POLICY IF EXISTS external_groups_admin_all ON public.external_groups;
DROP POLICY IF EXISTS external_groups_admin_read ON public.external_groups;
CREATE POLICY external_groups_admin_read ON public.external_groups
  FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));
DROP POLICY IF EXISTS external_groups_admin_insert ON public.external_groups;
CREATE POLICY external_groups_admin_insert ON public.external_groups
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()));
DROP POLICY IF EXISTS external_groups_admin_update ON public.external_groups;
CREATE POLICY external_groups_admin_update ON public.external_groups
  FOR UPDATE TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()))
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()));

DROP POLICY IF EXISTS external_channel_routing_admin_all ON public.external_channel_routing;
DROP POLICY IF EXISTS external_channel_routing_admin_read ON public.external_channel_routing;
CREATE POLICY external_channel_routing_admin_read ON public.external_channel_routing
  FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));
DROP POLICY IF EXISTS external_channel_routing_admin_insert ON public.external_channel_routing;
CREATE POLICY external_channel_routing_admin_insert ON public.external_channel_routing
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()));
DROP POLICY IF EXISTS external_channel_routing_admin_update ON public.external_channel_routing;
CREATE POLICY external_channel_routing_admin_update ON public.external_channel_routing
  FOR UPDATE TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()))
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()));
