-- DASH-056: metas com vigência.
--
-- Até aqui `goals_configurations` guardava só o alvo ATUAL: mudar a meta de 50 para 80
-- reescrevia o passado — o progresso de ontem, calculado com o alvo de hoje, aparecia
-- como 40% onde era 63%. E não havia como comparar períodos ("subimos ou descemos a meta?").
--
-- Passa a existir HISTÓRICO imutável:
--   * `goals_configurations` continua sendo "o alvo vigente" (leitura rápida, sem quebra
--     de contrato para quem já lê a tabela);
--   * `goals_configuration_history` recebe uma linha a cada mudança de alvo/estado, com a
--     versão anterior e a nova (`valid_from`/`valid_to`), por trigger.
--
-- O alvo de um instante é o da linha vigente naquele instante (`goal_target_at`).

CREATE TABLE IF NOT EXISTS public.goals_configuration_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_configuration_id uuid NOT NULL REFERENCES public.goals_configurations(id) ON DELETE CASCADE,
  profile_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  queue_id uuid REFERENCES public.queues(id) ON DELETE CASCADE,
  goal_type text NOT NULL,
  daily_target integer NOT NULL,
  weekly_target integer NOT NULL,
  monthly_target integer NOT NULL,
  is_active boolean NOT NULL,
  valid_from timestamptz NOT NULL DEFAULT now(),
  valid_to timestamptz,
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT goals_history_owner_check CHECK (
    (profile_id IS NOT NULL AND queue_id IS NULL) OR (profile_id IS NULL AND queue_id IS NOT NULL)
  ),
  CONSTRAINT goals_history_period_check CHECK (valid_to IS NULL OR valid_to > valid_from)
);

COMMENT ON TABLE public.goals_configuration_history IS
  'DASH-056 — histórico imutável das metas: cada mudança fecha a versão anterior (valid_to) e abre a nova (valid_from).';
COMMENT ON COLUMN public.goals_configuration_history.changed_by IS
  'Perfil que fez a mudança; NULL quando veio de automação/service role.';

-- Só pode haver UMA versão aberta por configuração.
CREATE UNIQUE INDEX IF NOT EXISTS goals_configuration_history_aberta_uidx
  ON public.goals_configuration_history (goal_configuration_id)
  WHERE valid_to IS NULL;

CREATE INDEX IF NOT EXISTS goals_configuration_history_owner_idx
  ON public.goals_configuration_history (profile_id, goal_type, valid_from DESC);

CREATE INDEX IF NOT EXISTS goals_configuration_history_owner_queue_idx
  ON public.goals_configuration_history (queue_id, goal_type, valid_from DESC);

ALTER TABLE public.goals_configuration_history ENABLE ROW LEVEL SECURITY;

-- Mesma visibilidade da tabela viva: dono, membros da fila e staff. Histórico é
-- leitura para quem pode ver a meta; escrita só por trigger/service role.
DROP POLICY IF EXISTS "Metas: historico visivel para quem ve a meta" ON public.goals_configuration_history;
CREATE POLICY "Metas: historico visivel para quem ve a meta"
ON public.goals_configuration_history
FOR SELECT
USING (
  profile_id IN (SELECT id FROM profiles WHERE user_id = auth.uid())
  OR queue_id IN (
    SELECT qm.queue_id FROM queue_members qm
    JOIN profiles p ON p.id = qm.profile_id
    WHERE p.user_id = auth.uid()
  )
  OR is_admin_or_supervisor(auth.uid())
);

REVOKE ALL ON public.goals_configuration_history FROM anon, authenticated;
GRANT SELECT ON public.goals_configuration_history TO authenticated;

-- Semente: a versão vigente hoje de cada configuração existente.
INSERT INTO public.goals_configuration_history (
  goal_configuration_id, profile_id, queue_id, goal_type,
  daily_target, weekly_target, monthly_target, is_active, valid_from
)
SELECT
  g.id, g.profile_id, g.queue_id, g.goal_type,
  g.daily_target, g.weekly_target, g.monthly_target, COALESCE(g.is_active, true), g.updated_at
FROM public.goals_configurations g
WHERE NOT EXISTS (
  SELECT 1 FROM public.goals_configuration_history h
  WHERE h.goal_configuration_id = g.id AND h.valid_to IS NULL
);

-- A partir de agora, cada UPDATE fecha a versão aberta e abre a nova com os valores novos.
CREATE OR REPLACE FUNCTION public.goals_configurations_historico()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_autor uuid;
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.daily_target IS NOT DISTINCT FROM OLD.daily_target
     AND NEW.weekly_target IS NOT DISTINCT FROM OLD.weekly_target
     AND NEW.monthly_target IS NOT DISTINCT FROM OLD.monthly_target
     AND NEW.is_active IS NOT DISTINCT FROM OLD.is_active THEN
    RETURN NEW;
  END IF;

  SELECT p.id INTO v_autor FROM public.profiles p WHERE p.user_id = auth.uid();

  UPDATE public.goals_configuration_history
     SET valid_to = now()
   WHERE goal_configuration_id = NEW.id
     AND valid_to IS NULL;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.goals_configuration_history (
      goal_configuration_id, profile_id, queue_id, goal_type,
      daily_target, weekly_target, monthly_target, is_active, valid_from, changed_by
    ) VALUES (
      NEW.id, NEW.profile_id, NEW.queue_id, NEW.goal_type,
      NEW.daily_target, NEW.weekly_target, NEW.monthly_target, COALESCE(NEW.is_active, true), COALESCE(NEW.created_at, now()), v_autor
    );
    RETURN NEW;
  END IF;

  -- UPDATE: também atualiza as chaves de dono, caso tenham mudado (não deveriam, mas o
  -- histórico não pode divergir da configuração).
  INSERT INTO public.goals_configuration_history (
    goal_configuration_id, profile_id, queue_id, goal_type,
    daily_target, weekly_target, monthly_target, is_active, valid_from, changed_by
  ) VALUES (
    NEW.id, NEW.profile_id, NEW.queue_id, NEW.goal_type,
    NEW.daily_target, NEW.weekly_target, NEW.monthly_target, COALESCE(NEW.is_active, true), now(), v_autor
  );
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.goals_configurations_historico() IS
  'DASH-056 — registra no histórico toda mudança de alvo/estado de goals_configurations.';

DROP TRIGGER IF EXISTS goals_configurations_historico ON public.goals_configurations;
CREATE TRIGGER goals_configurations_historico
  AFTER INSERT OR UPDATE ON public.goals_configurations
  FOR EACH ROW EXECUTE FUNCTION public.goals_configurations_historico();

-- Alvo VIGENTE em um instante (default: agora). Sem versão vigente naquele instante,
-- devolve a mais recente anterior; sem nenhuma, NULL (o chamador usa o padrão do tipo).
CREATE OR REPLACE FUNCTION public.goal_target_at(
  p_goal_configuration_id uuid,
  p_at timestamptz DEFAULT now()
)
RETURNS TABLE (daily_target integer, weekly_target integer, monthly_target integer, is_active boolean, valid_from timestamptz)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  SELECT h.daily_target, h.weekly_target, h.monthly_target, h.is_active, h.valid_from
  FROM public.goals_configuration_history h
  WHERE h.goal_configuration_id = p_goal_configuration_id
    AND h.valid_from <= p_at
    AND (h.valid_to IS NULL OR h.valid_to > p_at)
  ORDER BY h.valid_from DESC
  LIMIT 1;
$$;

COMMENT ON FUNCTION public.goal_target_at(uuid, timestamptz) IS
  'DASH-056 — alvo da meta vigente no instante informado (sem versão vigente, NULL).';

GRANT EXECUTE ON FUNCTION public.goal_target_at(uuid, timestamptz) TO authenticated;

-- Versão em lote: o Dashboard lê a vigência de TODAS as metas do usuário numa chamada só
-- (evita 3 requisições por render de card).
CREATE OR REPLACE FUNCTION public.goal_target_at_period(
  p_goal_configuration_ids uuid[],
  p_at timestamptz DEFAULT now()
)
RETURNS TABLE (
  goal_configuration_id uuid,
  daily_target integer,
  weekly_target integer,
  monthly_target integer,
  is_active boolean
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  SELECT DISTINCT ON (h.goal_configuration_id)
         h.goal_configuration_id, h.daily_target, h.weekly_target, h.monthly_target, h.is_active
  FROM public.goals_configuration_history h
  WHERE h.goal_configuration_id = ANY (p_goal_configuration_ids)
    AND h.valid_from <= p_at
    AND (h.valid_to IS NULL OR h.valid_to > p_at)
  ORDER BY h.goal_configuration_id, h.valid_from DESC;
$$;

COMMENT ON FUNCTION public.goal_target_at_period(uuid[], timestamptz) IS
  'DASH-056 — alvo vigente de várias metas no instante informado (uma linha por configuração; sem versão, fora do resultado).';

GRANT EXECUTE ON FUNCTION public.goal_target_at_period(uuid[], timestamptz) TO authenticated;
