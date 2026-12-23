-- 20261219196000_integ_zapp_destinos_barramento
-- Registra no barramento do kit (20261215021000_promo_eventos) os DOIS destinos que
-- assinam eventos do Zapp: `champions` (recebe `cliente.respondeu` e
-- `cliente.sinalizou_fechamento`) e `gifts` (recebe `cliente.respondeu`).
--
-- POR QUE A URL FICA NULA
--   O endereco da edge receptora (`eventos-inbox`) de Champions e Gifts so existe
--   depois do deploy delas naquele projeto. `evento_destinos.url` nasceu NOT NULL
--   no modelo do kit, entao esta migration relaxa a coluna para o destino poder ser
--   cadastrado antes do receptor existir. O despachante pula destino com url nula e
--   o evento continua na fila: nada e perdido. Quando o receptor subir, a URL e
--   preenchida com um `update evento_destinos set url = ..., ativo = true`.
--
-- SEGREDO
--   O valor nunca fica no banco: guarda-se so o NOME da variavel de ambiente da edge
--   (`PROMO_EVENTOS_CHAMPIONS` / `PROMO_EVENTOS_GIFTS`), como o kit exige.
--
-- NATUREZA: aditiva. Nenhum dado e apagado; `on conflict do nothing` deixa intacto
-- destino ja cadastrado (nao sobrescreve url nem tipos de quem ja configurou).

alter table public.evento_destinos alter column url drop not null;

-- Mantem o comentario original da coluna e so acrescenta o significado do NULO.
comment on column public.evento_destinos.url is
  'Endereco da edge receptora. NULO = destino cadastrado mas sem receptor publicado ainda: o despachante pula e o evento fica na outbox (nada de entrega para lugar nenhum).';

insert into public.evento_destinos (nome, url, tipos, segredo_env, nome_chave, ativo)
values
  ('champions', null, array['cliente.respondeu', 'cliente.sinalizou_fechamento'],
   'PROMO_EVENTOS_CHAMPIONS', 'ativa', true),
  ('gifts', null, array['cliente.respondeu'],
   'PROMO_EVENTOS_GIFTS', 'ativa', true)
on conflict (nome) do nothing;
