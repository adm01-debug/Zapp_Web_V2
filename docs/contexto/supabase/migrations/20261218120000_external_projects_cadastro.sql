CREATE TABLE IF NOT EXISTS public.external_projects (
  slug text PRIMARY KEY,
  nome text NOT NULL,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT external_projects_slug_chk CHECK (slug ~ '^[a-z][a-z0-9_]{1,39}$')
)

ALTER TABLE public.external_projects ENABLE ROW LEVEL SECURITY

GRANT SELECT ON public.external_projects TO authenticated

GRANT ALL ON public.external_projects TO service_role

DROP POLICY IF EXISTS external_projects_admin_read ON public.external_projects

DROP POLICY IF EXISTS external_projects_admin_insert ON public.external_projects

DROP POLICY IF EXISTS external_projects_admin_update ON public.external_projects

CREATE POLICY external_projects_admin_read ON public.external_projects
  FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()))

CREATE POLICY external_projects_admin_insert ON public.external_projects
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()))

CREATE POLICY external_projects_admin_update ON public.external_projects
  FOR UPDATE TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()))
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()))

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
ON CONFLICT (slug) DO UPDATE SET nome = excluded.nome, updated_at = now()

do $mig$
declare
  v_tabela text;
  v_con    text;
begin
  foreach v_tabela in array array[
    'external_groups',
    'external_channel_routing',
    'external_message_log'
  ] loop
    if to_regclass(format('public.%I', v_tabela)) is null then
      continue;
    end if;

    for v_con in
      select c.conname
      from pg_constraint c
      where c.conrelid = format('public.%I', v_tabela)::regclass
        and c.contype = 'c'
        and pg_get_constraintdef(c.oid) like '%project%'
    loop
      execute format('alter table public.%I drop constraint %I', v_tabela, v_con);
    end loop;

    execute format('alter table public.%I drop constraint if exists %I', v_tabela, v_tabela || '_project_fk');
    execute format(
      'alter table public.%I add constraint %I foreign key (project) references public.external_projects (slug) on update cascade on delete restrict',
      v_tabela, v_tabela || '_project_fk'
    );
  end loop;
end
$mig$
