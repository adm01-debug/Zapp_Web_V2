CREATE OR REPLACE FUNCTION public.tarefas_varrer_atrasos(p_agora timestamp with time zone DEFAULT now())
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  c_fuso  constant text := 'America/Sao_Paulo';
  c_abre  constant interval := interval '8 hours';   -- 08:00
  v_hoje  date;
  v_dia   timestamptz;
  v_chave text;
  v_dias  int;
  v_horas numeric;
  v_id    uuid;
  v_n     int := 0;
  t       public.tarefas%rowtype;
begin
  if p_agora is null then
    raise exception 'varrer_atrasos_sem_data' using errcode = '22023';
  end if;
  if to_regprocedure('public.eventos_publicar(text,text,jsonb,jsonb,text,integer)') is null then
    return 0;
  end if;
  -- Ninguem assina tarefa.atrasada: nao publica. Sem isto cada tarefa atrasada
  -- viraria 1 linha por dia em evento_publicacao_falha (sem_destino).
  if not exists (select 1 from public.evento_destinos d
                  where d.ativo and ('tarefa.atrasada' = any (d.tipos) or '*' = any (d.tipos))) then
    return 0;
  end if;
  v_hoje := (p_agora at time zone c_fuso)::date;
  if not public.tarefas_eh_dia_util(v_hoje) then
    return 0;
  end if;
  v_dia := v_hoje::timestamp at time zone c_fuso;

  for t in
    select * from public.tarefas
     where status not in ('done', 'cancelled') and prazo is not null and isfinite(prazo) and prazo < p_agora
     order by prazo, id
  loop
    v_chave := 'tarefa:' || t.id || ':atraso:' || to_char(v_hoje, 'YYYY-MM-DD');
    -- Ja publicado hoje: eventos_publicar devolveria o mesmo id; aqui so conta o novo.
    continue when exists (select 1 from public.outbox o where o.tipo = 'tarefa.atrasada' and o.chave_unica = v_chave);

    begin
      -- Primeiro as horas: levanta 22023 se o prazo e longe demais, antes do laco por dia.
      v_horas := round(public.tarefas_horas_uteis_entre(t.prazo, p_agora), 2);
      select count(*) into v_dias
        from generate_series((t.prazo at time zone c_fuso)::date, v_hoje, interval '1 day') as d
       where d::date + c_abre > (t.prazo at time zone c_fuso)
         and public.tarefas_eh_dia_util(d::date);
      continue when v_dias < 1;     -- venceu hoje depois da abertura: conta a partir de amanha

      v_id := public.eventos_publicar(
        'tarefa.atrasada', t.sistema,
        jsonb_strip_nulls(jsonb_build_object(
          'sistema_dono', t.sistema,
          'versao_dono', t.versao,
          'titulo', t.titulo,
          'tipo', t.tipo,
          'prazo', t.prazo,
          'dia', v_dia,
          'dias_uteis_atraso', v_dias,
          'atraso_horas_uteis', v_horas,
          'origem', public.tarefas_origem(t.regra_id, t.criado_por_id, t.responsavel_id),
          'responsavel_colaborador_id', t.responsavel_id)),
        jsonb_strip_nulls(jsonb_build_object('tarefa_dono_id', t.id, 'dp_colaborador_id', t.responsavel_id)),
        v_chave,
        1);
      if v_id is not null then
        v_n := v_n + 1;
      end if;
    exception when others then
      raise warning 'promo-tarefas: atraso da tarefa % nao publicado: %', t.id, sqlerrm;
    end;
  end loop;
  return v_n;
end;
$function$
