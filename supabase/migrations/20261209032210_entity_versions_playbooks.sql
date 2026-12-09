-- entity_versions_playbooks
-- Rollback (SQL executavel, na ordem):
--   drop trigger if exists trg_playbooks_entity_versions on public.playbooks;
--   drop function if exists public.entity_versions_snapshot();
--   (as linhas de entity_versions ficam; apague so com decisao do dono:
--    delete from public.entity_versions where entity_type = 'playbooks';)
--
-- Por que: entity_versions (RLS: leitura admin/supervisor; INSERT bloqueado para
-- authenticated desde 20260404174629, "trigger-only writes") nunca teve o gatilho que a
-- alimenta. Este e o primeiro: historico imutavel e numerado de playbooks. Gravacao so por
-- gatilho SECURITY DEFINER; ninguem no cliente escreve versao. Restaurar = o editor reaplica
-- `data` por UPDATE/INSERT normal em playbooks (RLS admin/supervisor), o que gera NOVA versao.
-- Retencao: 50 versoes mais recentes por entidade. Nao usar em tabela com segredo/PII.
CREATE OR REPLACE FUNCTION public.entity_versions_snapshot()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_type    text := TG_ARGV[0];
  v_row     jsonb;
  v_id      uuid;
  v_next    integer;
  v_summary text;
  v_campos  text;
BEGIN
  IF v_type IS NULL OR v_type = '' THEN
    RAISE EXCEPTION 'entity_versions_snapshot: informe o tipo da entidade em TG_ARGV[0]';
  END IF;

  IF TG_OP = 'DELETE' THEN
    v_row := to_jsonb(OLD);
  ELSE
    v_row := to_jsonb(NEW);
  END IF;
  v_id := (v_row ->> 'id')::uuid;

  IF TG_OP = 'INSERT' THEN
    v_summary := 'Criado';
  ELSIF TG_OP = 'DELETE' THEN
    v_summary := 'Excluído';
  ELSE
    -- UPDATE que so mexe em updated_at nao gera versao.
    IF (to_jsonb(NEW) - 'updated_at') = (to_jsonb(OLD) - 'updated_at') THEN
      RETURN NEW;
    END IF;
    SELECT string_agg(
             CASE k
               WHEN 'name' THEN 'nome'
               WHEN 'description' THEN 'descrição'
               WHEN 'category' THEN 'categoria'
               WHEN 'steps' THEN 'passos'
               WHEN 'is_active' THEN 'ativo'
               ELSE k
             END, ', ' ORDER BY k)
      INTO v_campos
      FROM jsonb_object_keys(to_jsonb(NEW)) AS k
     WHERE k <> 'updated_at'
       AND (to_jsonb(NEW) -> k) IS DISTINCT FROM (to_jsonb(OLD) -> k);
    v_summary := 'Editado: ' || coalesce(v_campos, 'campos');
  END IF;

  -- Serializa o version_number da entidade (edicao concorrente nao viola o UNIQUE).
  PERFORM pg_advisory_xact_lock(hashtextextended(v_type || ':' || v_id::text, 0));

  SELECT coalesce(max(version_number), 0) + 1
    INTO v_next
    FROM public.entity_versions
   WHERE entity_type = v_type AND entity_id = v_id;

  INSERT INTO public.entity_versions (entity_type, entity_id, version_number, data, changed_by, change_summary)
  VALUES (v_type, v_id, v_next, v_row, auth.uid(), v_summary);

  -- Retencao: mantem as 50 mais recentes da entidade.
  DELETE FROM public.entity_versions
   WHERE entity_type = v_type AND entity_id = v_id AND version_number <= v_next - 50;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.entity_versions_snapshot() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_playbooks_entity_versions ON public.playbooks;
CREATE TRIGGER trg_playbooks_entity_versions
  AFTER INSERT OR UPDATE OR DELETE ON public.playbooks
  FOR EACH ROW EXECUTE FUNCTION public.entity_versions_snapshot('playbooks');

COMMENT ON TABLE public.entity_versions IS
  'Histórico imutável e numerado por entidade (entity_type + entity_id + version_number). Gravado só por gatilho SECURITY DEFINER (entity_versions_snapshot); hoje versiona playbooks (criar/editar/excluir, 50 versões por entidade). Leitura admin/supervisor; INSERT bloqueado para authenticated.';
