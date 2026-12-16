CREATE OR REPLACE FUNCTION public.tarefas_registrar_evento()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_tipo text;
begin
  if tg_op = 'INSERT' then
    v_tipo := 'tarefa.criada';
  elsif new.status is distinct from old.status and new.status = 'done' then
    v_tipo := 'tarefa.concluida';
  elsif new.status is distinct from old.status and new.status = 'cancelled' then
    v_tipo := 'tarefa.cancelada';
  else
    v_tipo := 'tarefa.atualizada';
  end if;
  insert into public.tarefa_eventos (tarefa_id, tipo, versao, autor_id, dados)
  values (new.id, v_tipo, new.versao, public.tarefas_meu_colaborador_id(),
          jsonb_strip_nulls(jsonb_build_object(
            'status', new.status, 'responsavel_id', new.responsavel_id, 'prazo', new.prazo,
            -- A-03/A-04/A-06: o histórico do painel mostra a coluna, o motivo da perda,
            -- o resultado e o cronômetro sem ler outra tabela.
            'coluna_id', new.coluna_id,
            'motivo_cancelamento', case when new.status = 'cancelled' then new.motivo_cancelamento end,
            'resultado', case when new.status = 'done' then new.resultado end,
            'cronometro', case when tg_op = 'UPDATE'
                                and (new.cronometro_iniciado_em is null) <> (old.cronometro_iniciado_em is null)
                               then case when new.cronometro_iniciado_em is null then 'pausado' else 'iniciado' end end,
            'tempo_gasto_minutos', case when tg_op = 'UPDATE'
                                         and new.tempo_gasto_minutos is distinct from old.tempo_gasto_minutos
                                        then new.tempo_gasto_minutos end)));
  if tg_op = 'UPDATE' then
    perform public.tarefas_publicar_ponte(new, old.status, old.prazo);
  end if;
  return new;
end;
$function$
