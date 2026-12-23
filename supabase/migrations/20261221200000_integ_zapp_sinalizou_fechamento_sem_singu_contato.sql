-- 20261221200000_INTEG_zapp_sinalizou_fechamento_sem_singu_contato
-- Corrige a publicacao de `cliente.sinalizou_fechamento`: a versao original
-- (20261219195000_integ_zapp_publica_sinalizou_fechamento) enviava
-- `'singu_contato_id', new.id::text` -- o id do contato do ZAPP declarado como
-- id de contato do SINGU.
--
-- `public.contacts` nao tem nenhuma coluna singu_* e nao existe tabela do Singu
-- no schema public deste projeto (conferido em producao: `information_schema`
-- nao devolve nenhuma coluna singu_* em contacts nem tabela %singu% em public).
-- O Champions recebia o identificador do Zapp como se fosse do Singu e casava o
-- contato errado.
--
-- A chave `singu_contato_id` NAO faz parte do contrato v1 de
-- `cliente.sinalizou_fechamento` (obrigatorios: zapp_mensagem_id,
-- zapp_conversa_id, zapp_conexao_id). O vinculo Zapp -> Singu, quando houver,
-- e resolvido do lado do consumidor pelo identificador do proprio Zapp.
--
-- Nao altera a migration ja aplicada (regra 7 da secao 1 do CLAUDE.md): recria a
-- funcao com o mesmo corpo, apenas sem a chave espuria. O gatilho, a coluna
-- zapp_ultimo_sinal_em e o limpar-ao-reabrir continuam valendo.
--
-- rollback:
--   create or replace function public.zapp_publicar_sinalizou_fechamento() ... (versao de 20261219195000)

create or replace function public.zapp_publicar_sinalizou_fechamento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tipo   text := 'cliente.sinalizou_fechamento';
  v_chave  text;
begin
  if new.zapp_ultimo_sinal_em is not null then
    return new;
  end if;

  select m.external_id
    into v_chave
    from public.messages m
   where m.contact_id = new.id
     and m.external_id is not null
     and btrim(m.external_id) <> ''
   order by m.created_at desc
   limit 1;

  if v_chave is null then
    return new;
  end if;

  perform public.eventos_publicar(
    v_tipo,
    'zapp',
    jsonb_build_object(
      'gatilho',      'conversa_encerrada',
      'recebido_em',  now(),
      'canal',        'whatsapp'
    ),
    jsonb_build_object(
      'zapp_mensagem_id',  v_chave,
      'zapp_conversa_id',  new.id::text,
      'zapp_conexao_id',   'zapp'
    ),
    'sinal:' || new.id::text || ':' || clock_timestamp()::text,
    1
  );

  new.zapp_ultimo_sinal_em := now();
  return new;
exception
  when others then
    raise warning 'zapp_publicar_sinalizou_fechamento: %', sqlerrm;
    return new;
end;
$$;

comment on function public.zapp_publicar_sinalizou_fechamento() is
  'Publica cliente.sinalizou_fechamento no barramento (kit promo-tarefas) quando a conversa do contato e encerrada.';
