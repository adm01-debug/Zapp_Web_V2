CREATE OR REPLACE FUNCTION public.entity_versions_snapshot()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$
