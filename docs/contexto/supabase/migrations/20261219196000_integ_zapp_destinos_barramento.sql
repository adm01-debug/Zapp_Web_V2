alter table public.evento_destinos alter column url drop not null

comment on column public.evento_destinos.url is
  'Endereco da edge receptora. NULO = destino cadastrado mas sem receptor publicado ainda: o despachante pula e o evento fica na outbox (nada de entrega para lugar nenhum).'

insert into public.evento_destinos (nome, url, tipos, segredo_env, nome_chave, ativo)
values
  ('champions', null, array['cliente.respondeu', 'cliente.sinalizou_fechamento'],
   'PROMO_EVENTOS_CHAMPIONS', 'ativa', true),
  ('gifts', null, array['cliente.respondeu'],
   'PROMO_EVENTOS_GIFTS', 'ativa', true)
on conflict (nome) do nothing
